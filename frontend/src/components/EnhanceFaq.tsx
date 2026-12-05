
import FaqSection from "@/components/FaqSection";

const enhanceFaqs = [
  {
    question: "Is the online image enhancer free to use?",
    answer:
      "Yes. MeetTools offers a free online image enhancer. You can upload your image, enhance its appearance, and download the processed result. A free account also provides access to saved files and image history.",
  },
  {
    question: "Which image formats can I upload for enhancement?",
    answer:
      "MeetTools Image Enhancer supports JPG, JPEG, PNG, and WebP images. Upload the highest-quality original image available for better enhancement results.",
  },
  {
    question: "Will image enhancement change my original photo?",
    answer:
      "No. Your original uploaded image remains untouched. The enhanced result is generated as a separate output file that you can preview and download.",
  },
  {
    question: "Can an image enhancer fix a very blurry photo?",
    answer:
      "Image enhancement can improve the appearance of clarity, sharpness, and color, but it cannot guarantee recovery of details that were never captured. Very blurry or heavily pixelated photos may show limited improvement.",
  },
  {
    question: "Can I improve a dark or dull image online?",
    answer:
      "Image enhancement can help improve the appearance of dark, dull, or faded photos. Results depend on the original image quality and the details available in the uploaded picture.",
  },
  {
    question: "Can I enhance images without installing software?",
    answer:
      "Yes. MeetTools is an online image enhancer that works through your web browser. Upload your supported image, start enhancement, and download the result without installing desktop software.",
  },
  {
    question: "Can I resize or compress an image after enhancing it?",
    answer:
      "Yes. After enhancement, use the MeetTools Image Resizer to change image dimensions, adjust output quality, reduce file size, or convert your image into a supported format such as WebP or AVIF.",
  },
  {
    question: "What is the maximum image upload size?",
    answer:
      "The Image Enhancer accepts image files up to 10 MB. Supported input formats include JPG, PNG, and WebP.",
  },
  {
    question: "How long are uploaded images stored?",
    answer:
      "Files processed through MeetTools are subject to automatic deletion after 24 hours. Account history and file availability follow the same temporary storage policy.",
  },
  {
    question: "Does image enhancement always improve photo quality?",
    answer:
      "Results vary depending on the original image, resolution, compression, and available details. Enhancement may improve the appearance of an image, but it cannot guarantee perfect results for every photo.",
  },
];

export default function EnhanceFaq() {
  return <FaqSection items={enhanceFaqs} />;
}
