import type { Metadata } from "next";
import { Suspense } from "react";
import { Agenda, AgendaFallback } from "@/components/Agenda";
import { getToday, run, toSummary, upcomingEvents } from "@/lib/data";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Agenda de eventos",
  description:
    "Busque e filtre eventos de tecnologia no Brasil por data, cidade, estado, tema, formato e preço. Atualizado semanalmente pela ATPG.",
  alternates: { canonical: "/eventos" },
};

export default async function AgendaPage() {
  const today = await getToday();
  const summaries = upcomingEvents(today).map((event) => toSummary(event, today));

  return (
    <div className="page page--agenda">
      <header className="agenda-head">
        <h1>Agenda</h1>
        <p>
          {summaries.length} eventos de tecnologia verificados · atualizado em{" "}
          {formatDate(run.run_metadata.execution_date)}
        </p>
      </header>
      <Suspense fallback={<AgendaFallback events={summaries.slice(0, 24)} total={summaries.length} />}>
        <Agenda events={summaries} today={today} />
      </Suspense>
    </div>
  );
}
