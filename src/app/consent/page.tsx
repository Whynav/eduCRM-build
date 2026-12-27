import type { Metadata } from 'next';
import { ConsentForm } from './Form';

export const metadata: Metadata = { title: 'College admissions: may we contact you?', description: 'Say yes or no. It takes a few seconds.' };
export default function Page() { return <ConsentForm />; }
