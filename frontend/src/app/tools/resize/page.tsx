
import type { Metadata } from "next";
import ResizeFaq from "@/components/ResizeFaq";
import ResizeGuide from "@/components/Resizeguide";
import PresetLinks from "@/components/PresetLinks";
import ImageResizeTool from "@/components/tools/ImageResizeTool";


export const metadata: Metadata = {
  title: "Free Online Image Resizer | MeetTools",
  description:
    "Resize images online for free with MeetTools. Set custom width and height in pixels, maintain image proportions, and adjust image quality for websites, social media, and everyday use.",
  alternates: {
    canonical: "/tools/resize",
  },
  openGraph: {
    title: "Free Online Image Resizer | MeetTools",
    description:
      "Use MeetTools to resize images online for free. Set custom dimensions, maintain proportions, and adjust image quality for your images.",
    url: "https://www.meetools.online/tools/resize",
    type: "website",
  },
};


export default function ResizePage() {
  return (
    <>
      <ImageResizeTool />
      <ResizeGuide />
      <ResizeFaq />
      <PresetLinks currentHref="/tools/resize" />
    </>
  );
}
