import Host from "@/components/Host";
import Tv from "@/components/Tv";
// Один компьютер на всех: слева студия, справа пульт.
export default async function Page({ params }: { params: Promise<{ code: string }> }) { const { code } = await params; return <div className="solo"><Tv code={code} solo /><Host code={code} solo /></div>; }
