"use client";

import { use } from "react";
import IdeaEditor from "@/components/IdeaEditor";

export default function IdeaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <p className="p-8 text-center text-muted">Not a valid idea link.</p>;
  return <IdeaEditor id={id} />;
}
