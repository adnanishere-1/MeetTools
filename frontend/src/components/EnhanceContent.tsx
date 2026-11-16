
import Link from "next/link";
import FaqSection from "@/components/FaqSection";

const improvements = [
  {
    title: "Improve image quality",
    text: "Enhance the appearance of everyday photos, profile pictures, product images and other digital pictures.",
  },
  {
    title: "Upscale images",
    text: "Make smaller or low-resolution images larger while improving their overall appearance.",
  },
  {
    title: "Customize backgrounds",
    text: "Adjust the available background settings to get the image appearance you want before downloading.",
  },
];

const steps = [
  {
    title: "Upload your image",
    text: "Select a JPG, PNG or WebP image from your device to get started with online image enhancement.",
  },
  {
    title: "Adjust image enhancement settings",
    text: "Choose the available enhancement options and customize the background if needed.",
  },
  {
    title: "Preview and download",
    text: "Review your enhanced photo and download the improved image to your device.",
  },
];

const tips = [
  "Start with the highest-quality original image available. Very small or heavily compressed images may have limited improvement.",
  "Use moderate enhancement settings for more natural-looking results.",
  "Image enhancement can improve the appearance of existing details, but it cannot always recover details missing from the original photo.",
  "Enhance your image first, then resize or compress it to meet your website or upload requirements.",
];

function EnhanceGuide() {
  return (
    <section className="w-full bg-[#fff3ec] font-sans text-[#121212] pt-16 px-6">
      <div className="max-w-3xl mx-auto">
        <h2 className="text-3xl md:text-4xl font-black mb-4">
          How to Enhance Image Quality Online
        </h2>

        <p className="text-sm md:text-base text-[#555555] leading-relaxed mb-10">
          Looking for a simple way to enhance image quality online? MeetTools
          provides a free online image enhancer that helps improve the
          appearance of photos without installing desktop software. Upload
          your image, adjust the available enhancement settings and customize
          the background before downloading the result. Use it for profile
          pictures, product photos, social media images and everyday
          photographs.
        </p>

        <h3 className="text-xl font-black mb-4">
          What Can an Online Image Enhancer Improve?
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-12">
          {improvements.map((item) => (
            <div
              key={item.title}
              className="bg-white rounded-2xl border-2 border-[#fb8500]/20 p-5"
            >
              <p className="font-bold mb-1">{item.title}</p>
              <p className="text-sm text-[#555555] leading-relaxed">
                {item.text}
              </p>
            </div>
          ))}
        </div>

        <h3 className="text-xl font-black mb-4">
          How to Enhance Photos Online with MeetTools
        </h3>

        <ol className="space-y-3 mb-12">
          {steps.map((step, index) => (
            <li
              key={step.title}
              className="bg-white rounded-2xl border-2 border-[#fb8500]/20 p-5"
            >
              <p className="font-bold">
                <span className="text-[#c2410c]">{index + 1}.</span>{" "}
                {step.title}
              </p>
              <p className="text-sm text-[#555555] mt-1 leading-relaxed">
                {step.text}
              </p>
            </li>
          ))}
        </ol>

        <h3 className="text-xl font-black mb-4">
          Tips for Better Image Enhancement Results
        </h3>

        <ul className="space-y-2 mb-6 list-disc pl-5 text-sm text-[#555555] leading-relaxed">
          {tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>

        <p className="text-sm text-[#555555] leading-relaxed">
          After improving your photo, you may need to change its dimensions
          or file size. Use the{" "}
          <Link
            href="/tools/resize"
            className="font-bold text-[#c2410c] underline underline-offset-2"
          >
            free online image resizer
          </Link>{" "}
          from MeetTools to resize images for websites, forms and social
          media.
        </p>
      </div>
    </section>
  );
}

const enhanceFaqs = [
  {
    question: "Is the MeetTools Image Enhancer free to use?",
    answer:
      "Yes. You can use the MeetTools Image Enhancer online without installing desktop software. Check the tool for any account or usage requirements.",
  },
  {
    question: "How can I enhance image quality online?",
    answer:
      "Upload your photo to the MeetTools Image Enhancer, choose the available enhancement settings, preview the result and download your improved image.",
  },
  {
    question: "Which image formats can I enhance?",
    answer:
      "You can upload common image formats such as JPG, PNG and WebP. Use the highest-quality original image available for better results.",
  },
  {
    question: "Will enhancing an image change my original file?",
    answer:
      "The enhanced result is provided as a separate output file, so your original image remains unchanged.",
  },
  {
    question: "Can I customize the background of an image?",
    answer:
      "Yes. The tool provides background settings that you can adjust before downloading the enhanced result.",
  },
  {
    question: "Can an image enhancer fix a very blurry photo?",
    answer:
      "Image enhancement may improve the appearance of a blurry photo, but it cannot always recover details that were not captured in the original image.",
  },
  {
    question: "Can I resize an image after enhancing it?",
    answer:
      "Yes. You can use the MeetTools Image Resizer to change image dimensions, adjust quality and prepare your image for uploading.",
  },
  {
    question: "How long are uploaded images stored?",
    answer:
      "Uploaded files are automatically deleted after 24 hours.",
  },
];

function EnhanceFaq() {
  return <FaqSection items={enhanceFaqs} />;
}

export default function EnhanceContent() {
  return (
    <>
      <EnhanceGuide />
      <EnhanceFaq />
    </>
  );
}
