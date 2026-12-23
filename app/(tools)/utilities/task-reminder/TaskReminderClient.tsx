"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import { ToolInput } from "@/components/ui/ToolInput";
import { useToast } from "@/components/ui/Toast";
import { sendNotification } from "@/src/lib/notifications";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";

const LS_KEY = "karuvilab-tasks";

interface Task {
  id: string;
  text: string;
  dueDate: string;
  done: boolean;
  createdAt: string;
}

type Filter = "all" | "active" | "completed";

function getLocalTodayString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function loadTasks(): Task[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(LS_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function isOverdue(task: Task): boolean {
  if (!task.dueDate || task.done) return false;
  return task.dueDate < getLocalTodayString();
}

function saveTasks(tasks: Task[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(LS_KEY, JSON.stringify(tasks));
}

export default function TaskReminderClient() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [newText, setNewText] = useState("");
  const [newDue, setNewDue] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [mounted, setMounted] = useState(false);
  const [notificationStatus, setNotificationStatus] = useState<NotificationPermission | "unsupported">("default");
  const { toast } = useToast();
  const notifyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const loaded = loadTasks();
    Promise.resolve().then(() => {
      setTasks(loaded);
      setMounted(true);

      if (typeof window !== "undefined" && "Notification" in window) {
        setNotificationStatus(Notification.permission);
      } else {
        setNotificationStatus("unsupported");
      }
    });

    const todayStr = getLocalTodayString();
    const overdueCount = loaded.filter(t => isOverdue(t)).length;
    const dueTodayCount = loaded.filter(t => !t.done && t.dueDate === todayStr).length;

    if ((overdueCount > 0 || dueTodayCount > 0) && typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
      notifyTimerRef.current = setTimeout(() => {
        sendNotification("Task Reminder", {
          body: `You have ${dueTodayCount} task(s) due today and ${overdueCount} overdue.`,
          icon: "/icon.png"
        });
      }, 2000);
    }

    return () => {
      if (notifyTimerRef.current) clearTimeout(notifyTimerRef.current);
    };
  }, []);

  const handleEnableNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const perm = await Notification.requestPermission();
    setNotificationStatus(perm);
    if (perm === "granted") {
      toast("Browser reminders enabled for due tasks", "success");
    }
  };

  const persist = useCallback((updated: Task[]) => {
    setTasks(updated);
    saveTasks(updated);
  }, []);

  const addTask = () => {
    if (!newText.trim()) return;
    const task: Task = {
      id: crypto.randomUUID(),
      text: newText.trim(),
      dueDate: newDue,
      done: false,
      createdAt: new Date().toISOString(),
    };
    persist([task, ...tasks]);
    setNewText("");
    setNewDue("");
    toast("Task added successfully");
  };

  const toggleTask = (id: string) => {
    persist(tasks.map(t => (t.id === id ? { ...t, done: !t.done } : t)));
  };

  const deleteTask = (id: string) => {
    persist(tasks.filter(t => t.id !== id));
    toast("Task deleted", "info");
  };

  const clearCompleted = () => {
    persist(tasks.filter(t => !t.done));
    toast("Cleared completed tasks");
  };

  const filtered = tasks.filter(t =>
    filter === "all" ? true :
    filter === "active" ? !t.done :
    t.done
  );

  const activeCount = tasks.filter(t => !t.done).length;

  if (!mounted) {
    return (
      <div className="bg-surface border border-border p-6 rounded-4xl min-h-80 animate-pulse" />
    );
  }

  const inputContent = (
    <div className="grid grid-cols-1 md:grid-cols-[1fr,auto,auto] items-end gap-4">
      <ToolInput
        label="What needs to be done?"
        value={newText}
        onChange={setNewText}
        placeholder="e.g., Renew passport, Finish project..."
        description="Stored Locally"
      />
      <div className="space-y-2 flex flex-col">
        <label htmlFor="task-due-date" className="text-sm font-bold text-text-2">Due Date</label>
        <input
          id="task-due-date"
          type="date"
          className="px-4 py-3 bg-bg border border-border rounded-xl focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none transition-all text-sm font-medium min-h-11"
          value={newDue}
          onChange={e => setNewDue(e.target.value)}
        />
      </div>
      <button
        type="button"
        onClick={addTask}
        disabled={!newText.trim()}
        className="min-h-11 px-8 bg-primary text-light-text font-black rounded-xl hover:scale-102 active:scale-98 transition-all shadow-md disabled:opacity-50 disabled:grayscale disabled:scale-100 cursor-pointer"
      >
        Add Task
      </button>
    </div>
  );

  const outputContent = (
    <div className="flex flex-col h-full">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border mb-2">
        <div role="tablist" aria-label="Task filter" className="flex p-1 bg-bg border border-border rounded-xl">
          {(["all", "active", "completed"] as Filter[]).map(f => (
            <button
              type="button"
              role="tab"
              aria-selected={filter === f}
              key={f}
              onClick={() => setFilter(f)}
              className={`min-h-11 px-4 py-1.5 rounded-lg text-xs font-black capitalize transition-all cursor-pointer ${filter === f ? "bg-primary text-light-text shadow-md" : "text-text-3 hover:text-text-2"}`}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-4">
          <span className="text-xs font-black text-text-3 uppercase tracking-widest">{activeCount} Pending</span>
          {tasks.some(t => t.done) && (
            <button
              type="button"
              onClick={clearCompleted}
              className="min-h-11 px-2 text-xs font-black text-error uppercase tracking-widest hover:underline cursor-pointer"
            >
              Clear Done
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-16 text-center space-y-3">
          <div className="text-4xl opacity-20 grayscale" aria-hidden="true">📝</div>
          <p className="text-text-3 text-sm font-medium">
            {filter === "all" ? "Your task list is empty." :
             filter === "active" ? "No active tasks found." :
             "No completed tasks found."}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border/50">
          {filtered.map(task => {
            const overdue = isOverdue(task);
            return (
              <li key={task.id} className={`flex items-start gap-3 py-3 transition-all group ${task.done ? "opacity-60" : ""}`}>
                <button
                  type="button"
                  onClick={() => toggleTask(task.id)}
                  aria-label={task.done ? `Mark "${task.text}" as incomplete` : `Mark "${task.text}" as completed`}
                  aria-pressed={task.done}
                  className="min-w-11 min-h-11 flex items-center justify-center flex-shrink-0 cursor-pointer"
                >
                  <span
                    className={`w-6 h-6 rounded-lg border flex items-center justify-center transition-all ${task.done ? "bg-success border-success shadow-lg text-light-text" : "border-border bg-bg hover:border-primary"}`}
                  >
                    {task.done && (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={4} d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </span>
                </button>
                <div className="flex-1 min-w-0 pt-2">
                  <p className={`font-bold text-sm leading-snug ${task.done ? "line-through text-text-3" : "text-text"}`}>{task.text}</p>
                  {task.dueDate && (
                    <div className="flex items-center gap-2 mt-1.5">
                      <div className={`text-xs font-black px-2 py-0.5 rounded-md uppercase tracking-tighter ${overdue ? "bg-error text-light-text shadow-lg" : "bg-bg border border-border text-text-3"}`}>
                        {overdue ? "Overdue" : "Due"}
                      </div>
                      <span className={`text-xs font-medium ${overdue ? "text-error" : "text-text-3"}`}>
                        {new Date(task.dueDate + "T00:00:00").toLocaleDateString(undefined, { dateStyle: "medium" })}
                      </span>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => deleteTask(task.id)}
                  className="min-w-11 min-h-11 flex items-center justify-center p-2 text-text-3 hover:text-error transition-colors opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100 cursor-pointer"
                  aria-label={`Delete task "${task.text}"`}
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  const infoPanelContent = (
    <div className="space-y-4 text-center">
      <p className="text-xs text-text-3 font-black uppercase tracking-widest-lg">
        Data secured on your device via LocalStorage
      </p>
      {notificationStatus === "default" && (
        <button
          type="button"
          onClick={handleEnableNotifications}
          className="min-h-11 px-4 py-2 rounded-xl bg-surface border border-border text-xs font-bold text-primary hover:border-primary transition-colors cursor-pointer"
        >
          Enable Browser Alerts for Due Tasks
        </button>
      )}
      {notificationStatus === "denied" && (
        <p className="text-xs text-error font-bold uppercase tracking-widest text-center w-full">
          Web Notifications are blocked in browser settings. Due alerts remain visible inside this list.
        </p>
      )}
    </div>
  );

  return (
    <ToolWorkspace
      layout="stacked"
      input={inputContent}
      output={outputContent}
      infoPanel={infoPanelContent}
    />
  );
}
