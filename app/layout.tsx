import './globals.css';
import type { Metadata } from 'next';
export const metadata:Metadata={title:'Rangoli Mats | Handmade beauty for every occasion',description:'Shop beautiful handmade woollen-thread Rangoli Mats.'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
