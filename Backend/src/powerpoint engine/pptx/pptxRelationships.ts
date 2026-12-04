
/**
 * MeetTools PowerPoint Engine
 * PowerPoint Open XML Relationships
 *
 * Responsibilities:
 * - Generate package-level relationships
 * - Generate presentation relationships
 * - Generate slide relationships
 * - Generate slide-layout relationships
 * - Generate slide-master relationships
 * - Generate image relationships
 * - Validate relationship IDs and targets
 *
 * No external XML or PPTX library required.
 */

// ======================================================
// TYPES
// ======================================================

export type PptxRelationshipType =
  | "officeDocument"
  | "coreProperties"
  | "extendedProperties"
  | "slide"
  | "slideLayout"
  | "slideMaster"
  | "theme"
  | "image"
  | "notesSlide"
  | "notesMaster"
  | "presProps"
  | "viewProps"
  | "tableStyles"
  | "font"
  | "customXml"
  | "oleObject"
  | "package"
  | "hyperlink";

export type PptxRelationshipTargetMode = "Internal" | "External";

export interface PptxRelationship {
  id: string;
  type: PptxRelationshipType | string;
  target: string;
  targetMode?: PptxRelationshipTargetMode;
}

export interface PptxRelationshipOptions {
  includeXmlDeclaration?: boolean;
  validate?: boolean;
}

export interface PptxRelationshipCollection {
  readonly relationships: readonly PptxRelationship[];
  add(relationship: PptxRelationship): void;
  remove(id: string): boolean;
  get(id: string): PptxRelationship | undefined;
  has(id: string): boolean;
  clear(): void;
  toArray(): PptxRelationship[];
}

// ======================================================
// CONSTANTS
// ======================================================

export const PPTX_RELATIONSHIP_NAMESPACE =
  "http://schemas.openxmlformats.org/package/2006/relationships";

export const PPTX_RELATIONSHIP_BASE =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

export const PPTX_RELATIONSHIP_TYPES: Record<
  string,
  string
> = {
  officeDocument: `${PPTX_RELATIONSHIP_BASE}/officeDocument`,
  coreProperties:
    "http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties",
  extendedProperties:
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties",

  slide: `${PPTX_RELATIONSHIP_BASE}/slide`,
  slideLayout: `${PPTX_RELATIONSHIP_BASE}/slideLayout`,
  slideMaster: `${PPTX_RELATIONSHIP_BASE}/slideMaster`,
  theme: `${PPTX_RELATIONSHIP_BASE}/theme`,
  image: `${PPTX_RELATIONSHIP_BASE}/image`,

  notesSlide: `${PPTX_RELATIONSHIP_BASE}/notesSlide`,
  notesMaster: `${PPTX_RELATIONSHIP_BASE}/notesMaster`,
  presProps: `${PPTX_RELATIONSHIP_BASE}/presProps`,
  viewProps: `${PPTX_RELATIONSHIP_BASE}/viewProps`,
  tableStyles: `${PPTX_RELATIONSHIP_BASE}/tableStyles`,

  font: `${PPTX_RELATIONSHIP_BASE}/font`,
  customXml: `${PPTX_RELATIONSHIP_BASE}/customXml`,
  oleObject: `${PPTX_RELATIONSHIP_BASE}/oleObject`,
  package: `${PPTX_RELATIONSHIP_BASE}/package`,
  hyperlink: `${PPTX_RELATIONSHIP_BASE}/hyperlink`,
};

// ======================================================
// ERRORS
// ======================================================

export class PptxRelationshipError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PptxRelationshipError";
  }
}

export class DuplicateRelationshipIdError extends PptxRelationshipError {
  constructor(id: string) {
    super(`Duplicate PowerPoint relationship ID: ${id}`);
    this.name = "DuplicateRelationshipIdError";
  }
}

export class InvalidRelationshipError extends PptxRelationshipError {
  constructor(message: string) {
    super(message);
    this.name = "InvalidRelationshipError";
  }
}

// ======================================================
// XML HELPERS
// ======================================================

export function escapeRelationshipXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function unescapeRelationshipXml(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&");
}

// ======================================================
// VALIDATION
// ======================================================

export function validateRelationshipId(id: string): void {
  if (!id || !id.trim()) {
    throw new InvalidRelationshipError(
      "Relationship ID cannot be empty."
    );
  }

  if (!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(id)) {
    throw new InvalidRelationshipError(
      `Invalid relationship ID: ${id}`
    );
  }
}

export function validateRelationshipTarget(
  target: string
): void {
  if (!target || !target.trim()) {
    throw new InvalidRelationshipError(
      "Relationship target cannot be empty."
    );
  }

  if (target.includes("\0")) {
    throw new InvalidRelationshipError(
      "Relationship target contains a null character."
    );
  }

  if (target.includes("\\")) {
    throw new InvalidRelationshipError(
      `Relationship target must use forward slashes: ${target}`
    );
  }
}

export function validateRelationship(
  relationship: PptxRelationship
): void {
  validateRelationshipId(relationship.id);
  validateRelationshipTarget(relationship.target);

  if (!relationship.type || !relationship.type.trim()) {
    throw new InvalidRelationshipError(
      "Relationship type cannot be empty."
    );
  }

  if (
    relationship.targetMode !== undefined &&
    relationship.targetMode !== "Internal" &&
    relationship.targetMode !== "External"
  ) {
    throw new InvalidRelationshipError(
      `Invalid target mode: ${relationship.targetMode}`
    );
  }

  if (
    relationship.targetMode !== "External" &&
    /^[a-z][a-z0-9+.-]*:/i.test(relationship.target)
  ) {
    throw new InvalidRelationshipError(
      `Internal relationship target must be a package-relative path: ${relationship.target}`
    );
  }
}

// ======================================================
// RELATIONSHIP COLLECTION
// ======================================================

export class PptxRelationshipManager
  implements PptxRelationshipCollection
{
  private items: Map<string, PptxRelationship> =
    new Map();

  get relationships(): readonly PptxRelationship[] {
    return this.toArray();
  }

  add(relationship: PptxRelationship): void {
    validateRelationship(relationship);

    if (this.items.has(relationship.id)) {
      throw new DuplicateRelationshipIdError(
        relationship.id
      );
    }

    this.items.set(relationship.id, {
      ...relationship,
    });
  }

  addMany(
    relationships: PptxRelationship[]
  ): void {
    for (const relationship of relationships) {
      this.add(relationship);
    }
  }

  remove(id: string): boolean {
    return this.items.delete(id);
  }

  get(id: string): PptxRelationship | undefined {
    const relationship = this.items.get(id);

    return relationship
      ? { ...relationship }
      : undefined;
  }

  has(id: string): boolean {
    return this.items.has(id);
  }

  clear(): void {
    this.items.clear();
  }

  toArray(): PptxRelationship[] {
    return Array.from(this.items.values()).map(
      (relationship) => ({ ...relationship })
    );
  }

  get size(): number {
    return this.items.size;
  }

  nextId(prefix = "rId"): string {
    let index = 1;

    while (this.items.has(`${prefix}${index}`)) {
      index++;
    }

    return `${prefix}${index}`;
  }

  addWithGeneratedId(
    relationship: Omit<PptxRelationship, "id">,
    prefix = "rId"
  ): string {
    const id = this.nextId(prefix);

    this.add({
      ...relationship,
      id,
    });

    return id;
  }
}

// ======================================================
// XML GENERATOR
// ======================================================

export function createRelationshipXml(
  relationship: PptxRelationship
): string {
  validateRelationship(relationship);

  const attributes = [
    `Id="${escapeRelationshipXml(relationship.id)}"`,
    `Type="${escapeRelationshipXml(
      resolveRelationshipType(relationship.type)
    )}"`,
    `Target="${escapeRelationshipXml(relationship.target)}"`,
  ];

  if (relationship.targetMode) {
    attributes.push(
      `TargetMode="${relationship.targetMode}"`
    );
  }

  return `<Relationship ${attributes.join(" ")} />`;
}

export function createRelationshipsXml(
  relationships: PptxRelationship[],
  options: PptxRelationshipOptions = {}
): string {
  const {
    includeXmlDeclaration = true,
    validate = true,
  } = options;

  const ids = new Set<string>();

  const relationshipXml = relationships.map(
    (relationship) => {
      if (validate) {
        validateRelationship(relationship);
      }

      if (ids.has(relationship.id)) {
        throw new DuplicateRelationshipIdError(
          relationship.id
        );
      }

      ids.add(relationship.id);

      return createRelationshipXml(relationship);
    }
  );

  const declaration = includeXmlDeclaration
    ? '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    : "";

  return (
    declaration +
    `<Relationships xmlns="${PPTX_RELATIONSHIP_NAMESPACE}">` +
    relationshipXml.join("") +
    "</Relationships>"
  );
}

// ======================================================
// TYPE RESOLUTION
// ======================================================

export function resolveRelationshipType(
  type: string
): string {
  if (
    type.startsWith("http://") ||
    type.startsWith("https://")
  ) {
    return type;
  }

  const resolved = PPTX_RELATIONSHIP_TYPES[type];

  if (!resolved) {
    throw new InvalidRelationshipError(
      `Unknown relationship type: ${type}`
    );
  }

  return resolved;
}

// ======================================================
// PACKAGE RELATIONSHIPS
// ======================================================

export function createPackageRelationships(): PptxRelationship[] {
  return [
    {
      id: "rId1",
      type: "officeDocument",
      target: "ppt/presentation.xml",
    },
    {
      id: "rId2",
      type: "coreProperties",
      target: "docProps/core.xml",
    },
    {
      id: "rId3",
      type: "extendedProperties",
      target: "docProps/app.xml",
    },
  ];
}

// ======================================================
// PRESENTATION RELATIONSHIPS
// ======================================================

export interface PptxPresentationRelationshipOptions {
  slideCount: number;
  includePresProps?: boolean;
  includeViewProps?: boolean;
  includeTableStyles?: boolean;
}

export function createPresentationRelationships(
  options: PptxPresentationRelationshipOptions
): PptxRelationship[] {
  const {
    slideCount,
    includePresProps = true,
    includeViewProps = true,
    includeTableStyles = true,
  } = options;

  if (
    !Number.isInteger(slideCount) ||
    slideCount < 0
  ) {
    throw new InvalidRelationshipError(
      "Slide count must be a non-negative integer."
    );
  }

  const relationships: PptxRelationship[] = [];

  for (let index = 1; index <= slideCount; index++) {
    relationships.push({
      id: `rId${index}`,
      type: "slide",
      target: `slides/slide${index}.xml`,
    });
  }

  let nextId = slideCount + 1;

  relationships.push({
    id: `rId${nextId++}`,
    type: "slideMaster",
    target: "slideMasters/slideMaster1.xml",
  });

  if (includePresProps) {
    relationships.push({
      id: `rId${nextId++}`,
      type: "presProps",
      target: "presProps.xml",
    });
  }

  if (includeViewProps) {
    relationships.push({
      id: `rId${nextId++}`,
      type: "viewProps",
      target: "viewProps.xml",
    });
  }

  if (includeTableStyles) {
    relationships.push({
      id: `rId${nextId++}`,
      type: "tableStyles",
      target: "tableStyles.xml",
    });
  }

  return relationships;
}

// ======================================================
// SLIDE RELATIONSHIPS
// ======================================================

export interface PptxSlideImageRelationship {
  relationshipId: string;
  target: string;
}

export function createSlideRelationships(
  images: PptxSlideImageRelationship[] = [],
  layoutTarget = "../slideLayouts/slideLayout1.xml"
): PptxRelationship[] {
  const relationships: PptxRelationship[] = [
    {
      id: "rIdLayout",
      type: "slideLayout",
      target: layoutTarget,
    },
  ];

  const usedIds = new Set<string>(["rIdLayout"]);

  for (const image of images) {
    if (usedIds.has(image.relationshipId)) {
      throw new DuplicateRelationshipIdError(
        image.relationshipId
      );
    }

    usedIds.add(image.relationshipId);

    relationships.push({
      id: image.relationshipId,
      type: "image",
      target: image.target,
    });
  }

  return relationships;
}

// ======================================================
// SLIDE MASTER RELATIONSHIPS
// ======================================================

export function createSlideMasterRelationships(): PptxRelationship[] {
  return [
    {
      id: "rId1",
      type: "slideLayout",
      target: "../slideLayouts/slideLayout1.xml",
    },
    {
      id: "rId2",
      type: "theme",
      target: "../theme/theme1.xml",
    },
  ];
}

// ======================================================
// SLIDE LAYOUT RELATIONSHIPS
// ======================================================

export function createSlideLayoutRelationships(): PptxRelationship[] {
  return [
    {
      id: "rId1",
      type: "slideMaster",
      target: "../slideMasters/slideMaster1.xml",
    },
  ];
}

// ======================================================
// NOTES RELATIONSHIPS
// ======================================================

export function createNotesSlideRelationships(
  slideNumber: number
): PptxRelationship[] {
  if (
    !Number.isInteger(slideNumber) ||
    slideNumber < 1
  ) {
    throw new InvalidRelationshipError(
      "Slide number must be a positive integer."
    );
  }

  return [
    {
      id: "rId1",
      type: "slide",
      target: `../slides/slide${slideNumber}.xml`,
    },
    {
      id: "rId2",
      type: "notesMaster",
      target: "../notesMasters/notesMaster1.xml",
    },
  ];
}

// ======================================================
// HYPERLINK RELATIONSHIPS
// ======================================================

export function createHyperlinkRelationship(
  id: string,
  url: string
): PptxRelationship {
  let parsedUrl: URL;

  try {
    parsedUrl = new URL(url);
  } catch {
    throw new InvalidRelationshipError(
      `Invalid hyperlink URL: ${url}`
    );
  }

  if (
    parsedUrl.protocol !== "http:" &&
    parsedUrl.protocol !== "https:" &&
    parsedUrl.protocol !== "mailto:"
  ) {
    throw new InvalidRelationshipError(
      `Unsupported hyperlink protocol: ${parsedUrl.protocol}`
    );
  }

  return {
    id,
    type: "hyperlink",
    target: url,
    targetMode: "External",
  };
}

// ======================================================
// IMAGE RELATIONSHIP HELPERS
// ======================================================

export function createImageRelationship(
  id: string,
  imageTarget: string
): PptxRelationship {
  return {
    id,
    type: "image",
    target: imageTarget,
  };
}

export function createImageRelationships(
  images: Array<{
    id: string;
    target: string;
  }>
): PptxRelationship[] {
  const manager = new PptxRelationshipManager();

  for (const image of images) {
    manager.add(
      createImageRelationship(
        image.id,
        image.target
      )
    );
  }

  return manager.toArray();
}

// ======================================================
// RELATIONSHIP LOOKUP
// ======================================================

export function findRelationshipById(
  relationships: PptxRelationship[],
  id: string
): PptxRelationship | undefined {
  return relationships.find(
    (relationship) => relationship.id === id
  );
}

export function findRelationshipsByType(
  relationships: PptxRelationship[],
  type: string
): PptxRelationship[] {
  const expectedType = resolveRelationshipType(type);

  return relationships.filter(
    (relationship) =>
      resolveRelationshipType(relationship.type) ===
      expectedType
  );
}

// ======================================================
// VALIDATE RELATIONSHIP COLLECTION
// ======================================================

export function validateRelationshipCollection(
  relationships: PptxRelationship[]
): void {
  const ids = new Set<string>();

  for (const relationship of relationships) {
    validateRelationship(relationship);

    if (ids.has(relationship.id)) {
      throw new DuplicateRelationshipIdError(
        relationship.id
      );
    }

    ids.add(relationship.id);
  }
}

// ======================================================
// FACTORY
// ======================================================

export function createRelationshipManager(
  relationships: PptxRelationship[] = []
): PptxRelationshipManager {
  const manager = new PptxRelationshipManager();

  manager.addMany(relationships);

  return manager;
}
