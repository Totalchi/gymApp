"use client";

import { useOrder } from "./MoveControls";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { DayCard } from "@/components/DayCard";

import type { RoutineDayWithExercises } from "@/lib/types";

export function RoutineDays({
  days: initialDays,
  routineId,
}: {
  days: RoutineDayWithExercises[];
  routineId: string;
}) {
  const { rows: days, move, controls, feedback } = useOrder(initialDays, routineId, null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = days.findIndex((d) => d.id === active.id);
    const newIndex = days.findIndex((d) => d.id === over.id);
    void move(oldIndex, newIndex);
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={days.map((d) => d.id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-5">
          {feedback}
          {days.map((day, i) => (
            <DayCard order={controls(i)} key={day.id} day={day} routineId={routineId} sortable />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}
