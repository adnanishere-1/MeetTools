
const steps = [
  {
    title: "Upload an image",
    text: "Upload a JPG, JPEG, PNG, or WebP image from your device. Start resizing online without creating an account or installing desktop software.",
  },
  {
    title: "Set image dimensions",
    text: "Enter your preferred image width and height in pixels. Maintain the original aspect ratio when needed, choose an available output format such as JPG, PNG, WebP, or AVIF, and adjust image quality or target file size when supported.",
  },
  {
    title: "Resize and compress your image",
    text: "Click Resize & Compress Image to process your picture. MeetTools applies your selected dimensions and output settings to create a resized image.",
  },
  {
    title: "Preview and download your resized image",
    text: "Preview the resized result and download your image. Use it for websites, social media profiles, online forms, email attachments, and other digital platforms.",
  },
];

export default function ResizeGuide() {
  return (
    <section
      className="w-full bg-[#fff3ec] font-sans text-[#121212] pt-16 px-6"
      aria-labelledby="resize-guide-heading"
    >
      <div className="max-w-3xl mx-auto">
        <h2
          id="resize-guide-heading"
          className="text-3xl md:text-4xl font-black mb-4"
        >
          How to Resize an Image Online for Free
        </h2>

        <p className="text-sm md:text-base text-[#555555] leading-relaxed mb-8">
          MeetTools is a free online image resizer that helps you change
          image dimensions, resize pictures in pixels, and reduce image
          file size. Prepare images for websites, social media, email
          attachments, and online applications by choosing your preferred
          width and height. Resize images directly in your browser without
          installing additional desktop software.
        </p>

        <h3 className="text-xl font-black mb-4">
          How to Resize an Image in 4 Steps
        </h3>

        <ol className="space-y-3">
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

        <h3 className="text-xl font-black mt-8 mb-3">
          Why Should You Resize Images?
        </h3>

        <p className="text-sm md:text-base text-[#555555] leading-relaxed">
          Resizing an image changes its width and height to match the
          requirements of a website, social media platform, or online
          application. Smaller image dimensions can help prepare pictures
          for profile photos, email attachments, and web pages. Adjusting
          image dimensions and output quality can also reduce file size,
          making images easier to upload and share. The final file size
          depends on the original image, selected dimensions, quality,
          and output format.
        </p>

        <h3 className="text-xl font-black mt-8 mb-3">
          Resize Images for Different Platforms
        </h3>

        <p className="text-sm md:text-base text-[#555555] leading-relaxed pb-12">
          Different websites and platforms may require different image
          dimensions and file sizes. Use the MeetTools image resizer to
          prepare pictures for website content, social media profiles,
          digital forms, email, and everyday online use. Enter the
          dimensions required by your destination platform before
          downloading the resized image.
        </p>
      </div>
    </section>
  );
}
