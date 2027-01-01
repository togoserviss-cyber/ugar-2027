import Tv from "@/components/Tv";
import { LINES } from "@/lib/lines";
import { clip } from "@/lib/voice";
export default async function Page({ params }: { params: Promise<{ code: string }> }) { return <Tv code={(await params).code} welcome={clip(LINES.welcome[0])} />; }
