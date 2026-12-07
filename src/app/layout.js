import { blogFontClasses } from "./blog-fonts";
import "./globals.css";

export const metadata = {
  title: "Jaden's Blog",
  description: "IT Systems & Architecture journal, manuals, and writeups.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="dark">
      <body
          className={`${blogFontClasses} font-body-md text-on-surface selection:bg-primary-container selection:text-on-primary-container`}
      >
        {children}
      </body>
    </html>
  );
}
