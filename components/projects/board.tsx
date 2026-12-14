"use client";

import { useTransition } from "react";
import Link from "next/link";
import { projectAction } from "@/app/project-actions";
import { taskStates } from "@/lib/projects/schema";
import { Button } from "@/components/ui/button";

type Card = {
  id: string;
  project: string;
  name: string;
  status: string;
  note: string;
  writable: boolean;
  href: string;
};
export function TaskBoard({ cards, org }: { cards: Card[]; org: string }) {
  const dragType = "application/x-maha-task";
  const [pending, start] = useTransition();
  function move(card: Card, status: string) {
    if (!card.writable || card.status === status || pending) return;
    const data = new FormData();
    for (const [key, value] of Object.entries({
      org,
      area: "tasks",
      table: "tasks",
      id: card.id,
      project: card.project,
      intent: "move",
      previous: card.status,
      status,
    }))
      data.set(key, value);
    start(() => projectAction(data));
  }
  return (
    <section
      aria-label="Kanban de tareas"
      aria-busy={pending}
      className="overflow-x-auto pb-3"
    >
      <div className="grid grid-flow-col auto-cols-[minmax(200px,1fr)] gap-3">
        {Object.entries(taskStates).map(([key, label]) => (
          <section
            key={key}
            className="panel p-3 min-h-44"
            onDragOver={(event) => {
              if (event.dataTransfer.types.includes(dragType)) {
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
              }
            }}
            onDrop={(event) => {
              event.preventDefault();
              const card = cards.find(
                (c) => c.id === event.dataTransfer.getData(dragType),
              );
              if (card) move(card, key);
            }}
          >
            <h2 className="mb-3">
              {label} · {cards.filter((c) => c.status === key).length}
            </h2>
            {cards
              .filter((c) => c.status === key)
              .map((card) => (
                <article
                  key={card.id}
                  draggable={card.writable && !pending}
                  onDragStart={(event) => {
                    event.dataTransfer.setData(dragType, card.id);
                    event.dataTransfer.effectAllowed = "move";
                  }}
                  className="mb-2 rounded-lg border p-3 grid gap-2"
                >
                  <Link
                    href={card.href}
                    className="font-semibold"
                    draggable={false}
                  >
                    {card.name}
                  </Link>
                  <p>{card.note}</p>
                  {card.writable && (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        move(
                          card,
                          String(
                            new FormData(event.currentTarget).get("stage"),
                          ),
                        );
                      }}
                      className="grid gap-2"
                    >
                      <select
                        className="control"
                        name="stage"
                        defaultValue={card.status}
                        aria-label={"Mover " + card.name}
                      >
                        {Object.entries(taskStates).map(([value, text]) => (
                          <option value={value} key={value}>
                            {text}
                          </option>
                        ))}
                      </select>
                      <Button
                        type="submit"
                        variant="outline"
                        disabled={pending}
                      >
                        Mover
                      </Button>
                    </form>
                  )}
                </article>
              ))}
          </section>
        ))}
      </div>
    </section>
  );
}
