import "@fontsource-variable/inter/index.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "./style.css";
export const metadata = {
  title: "ROUNDTRIP — Double kettlebell training log",
  description: "Reconstruct a double kettlebell complex and preview each lift.",
};
export const viewport = { themeColor: "#f6f4ea", viewportFit: "cover" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
import "./refined.css";
import "./mission.css";
import "./tour.css";
