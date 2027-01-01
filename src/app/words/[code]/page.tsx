import Words from "@/components/Words";
export default async function Page({ params }: { params: Promise<{ code: string }> }) { return <Words code={(await params).code} />; }
