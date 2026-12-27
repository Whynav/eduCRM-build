import type { Metadata } from 'next';
import { JoinCall } from './Join';

export const metadata: Metadata = { title: 'College admissions: join your call', description: 'It opens in your browser. Nothing to install, and your number is not shared.' };
export default function Page() { return <JoinCall />; }
