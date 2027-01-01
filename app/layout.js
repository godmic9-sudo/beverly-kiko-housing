import './globals.css';
import Providers from './providers';
import { GeistSans } from 'geist/font/sans';

export const metadata = {
  title: 'Beverly and Kiko Housing Property Uganda',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={GeistSans.variable}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
