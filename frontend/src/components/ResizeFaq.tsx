
import FaqSection from "@/components/FaqSection";

const resizeFaqs = [
  {
    question: "Is the online image resizer free to use?",
    answer:
      "Yes. MeetTools offers a free online image resizer. You can upload an image, set your preferred width and height, resize it, and download the result without creating an account.",
  },
  {
    question: "How can I resize an image without losing quality?",
    answer:
      "Choose suitable image dimensions and adjust the output quality settings. Higher quality settings generally preserve more visual detail, while stronger compression can reduce file size but may affect image quality. Some quality changes are unavoidable when resizing or converting images.",
  },
  {
    question: "Can I resize an image by pixels?",
    answer:
      "Yes. Enter your preferred width and height in pixels to resize an image to specific dimensions. Use the aspect ratio option when available to maintain the original image proportions.",
  },
  {
    question: "Can I resize and convert images to WebP or AVIF?",
    answer:
      "Yes. You can resize images and select supported output formats such as JPG, PNG, WebP, or AVIF when available. Choose your preferred format and quality settings before downloading.",
  },
  {
    question: "Which image formats can I upload?",
    answer:
      "The image resizer supports JPG, JPEG, PNG, and WebP input images. Available output formats may include JPG, PNG, WebP, and AVIF, depending on the tool settings.",
  },
  {
    question: "Can I reduce image file size while resizing?",
    answer:
      "Yes. You can adjust image dimensions and output quality to help reduce file size. The final size depends on the original image, selected dimensions, output format, and quality settings.",
  },
  {
    question: "Do I need an account to resize images online?",
    answer:
      "No. You can use guest mode to resize and download images without signing up. A free account also provides access to saved files and image history.",
  },
  {
    question: "How long are uploaded images stored?",
    answer:
      "Files saved to your account are automatically deleted after 24 hours. In guest mode, files are discarded after processing.",
  },
  {
    question: "Can I resize images for social media and websites?",
    answer:
      "Yes. You can enter custom image dimensions to prepare pictures for social media profiles, website content, email attachments, online forms, and other digital platforms. Check the recommended dimensions of your destination platform before resizing.",
  },
  {
    question: "Do I need to install software to resize an image?",
    answer:
      "No. MeetTools is an online image resizer that you can use through a web browser. Upload your image, choose the required dimensions, and download the resized result.",
  },
];

export default function ResizeFaq() {
  return <FaqSection items={resizeFaqs} />;
}
