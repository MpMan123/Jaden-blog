import { Inter, Hanken_Grotesk, JetBrains_Mono } from 'next/font/google';

const inter = Inter({ variable: '--font-inter', subsets: ['latin'] });
const hankenGrotesk = Hanken_Grotesk({ variable: '--font-hanken-grotesk', subsets: ['latin'] });
const jetBrainsMono = JetBrains_Mono({ variable: '--font-jetbrains-mono', subsets: ['latin'] });

export const blogFontClasses = [inter, hankenGrotesk, jetBrainsMono]
  .map((font) => font.variable)
  .join(' ');
