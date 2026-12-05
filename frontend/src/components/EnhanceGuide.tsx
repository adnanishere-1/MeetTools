
import Link from "next/link";

const improvements = [
  {
    title: "Image sharpness and clarity",
    text: "Improve the appearance of soft or slightly blurry photos, making details look crisper and easier to see.",
  },
  {
    title: "Brightness and contrast",
    text: "Improve the appearance of dark photos and add visual depth to flat or washed-out pictures.",
  },
  {
    title: "Image color",
    text: "Make dull or faded images look more vibrant while maintaining a natural appearance.",
  },
];

const steps = [
  {
    title: "Upload your image",
    text: "Choose a JPG, JPEG, PNG, or WebP image from your device. Make sure your image meets the tool's upload requirements.",
  },
  {
    title: "Enhance your image",
    text: "Start the image enhancement process and wait while MeetTools processes your uploaded picture.",
  },
  {
    title: "Preview and download",
    text: "Review the enhanced image and download the result in your preferred supported output format.",
  },
];

const tips = [
  "Start with the highest-quality original image available. Enhancing a good-quality photo generally produces better results than processing a tiny, heavily compressed image.",
  "Use moderate improvements for a more natural-looking result.",
  "Image enhancement can improve the appearance of existing details, but it cannot guarantee recovery of information that was never captured.",
  "Enhance your image first, then resize or compress it to meet the dimensions and file size requirements of your website or online form.",
];

export default function EnhanceGuide() {
  return (
    <section
      className="w-full bg-[#fff3ec] font-sans text-[#121212] pt-16 px-6"
      aria-labelledby="enhance-guide-heading"
    >
      <div className="max-w-3xl mx-auto">
        <h2
          id="enhance-guide-heading"
          className="text-3xl md:text-4xl font-black mb-4"
        >
          Free Online Image Enhancer
        </h2>

        <p className="text-sm md:text-base text-[#555555] leading-relaxed mb-10">
          Improve the appearance of dark, dull, or slightly blurry photos
          with the free MeetTools online image enhancer. Enhance images
          directly in your browser without installing desktop software.
          Prepare profile pictures, product photos, social media images,
          and everyday pictures for clearer and more visually appealing
          results. Upload your image, process it online, and download
          the enhanced result.
        </p>

        <h3 className="text-xl font-black mb-4">
          What Can You Improve with an Image Enhancer?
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
          How to Enhance an Image Online in 3 Steps
        </h3>

        <ol className="space-y-3 mb-12">
          {steps.map((step, index) => (
            <li
              key={step.title}
              className="bg-white rounded-2xl border-2 border-[#fb8500]/20 p-5"
            >
              <p className="font-bold">
                <span className="text-[#c2410c]">
                  {index + 1}.
                </span>{" "}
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

        <ul className="space-y-2 mb-8 list-disc pl-5 text-sm text-[#555555] leading-relaxed">
          {tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>

        <h3 className="text-xl font-black mb-3">
          Resize or Compress Your Enhanced Image
        </h3>

        <p className="text-sm text-[#555555] leading-relaxed">
          After enhancing your photo, you may need to adjust its
          dimensions or file size for a website, social media platform,
          or online application. Use our{" "}
          <Link
            href="/tools/resize"
            className="font-bold text-[#c2410c] underline underline-offset-2"
          >
            free online image resizer and compressor
          </Link>{" "}
          to resize your picture or convert it into a supported format
          such as WebP.
        </p>
      </div>
    </section>
  );
}
