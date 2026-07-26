"use client";

import { TASKS, type TaskId } from "@/lib/types";

interface TaskTogglesProps {
  enabled: Record<TaskId, boolean>;
  onChange: (id: TaskId, value: boolean) => void;
  disabled?: boolean;
}

export function TaskToggles({ enabled, onChange, disabled }: TaskTogglesProps) {
  return (
    <div className="task-toggles" role="group" aria-label="Analysis tasks">
      {TASKS.map((task) => {
        const on = enabled[task.id];
        return (
          <button
            key={task.id}
            type="button"
            className={`task-chip ${on ? "on" : "off"}`}
            aria-pressed={on}
            disabled={disabled}
            title={task.description}
            onClick={() => onChange(task.id, !on)}
          >
            <span className="task-chip-dot" />
            <span className="task-chip-label">{task.label}</span>
          </button>
        );
      })}
    </div>
  );
}
