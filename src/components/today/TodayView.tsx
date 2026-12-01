import React, { useState, useMemo } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  DragOverlay,
} from '@dnd-kit/core';
import type { DragStartEvent, DragEndEvent } from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import confetti from 'canvas-confetti';
import type { Task, Category, DayStats, DailyPlanItem } from '../../types';
import { TodayTaskItem } from './TodayTaskItem';
import { BacklogTaskItem } from './BacklogTaskItem';
import { DragOverlayItem } from './DragOverlayItem';
import { TaskCompletionModal } from './TaskCompletionModal';
import { IconHelper } from '../common/IconHelper';
import { TimetableView } from './TimetableView';
import { formatDateKey } from '../../utils/storage';
import {
  Calendar,
  CheckCircle2,
  ListTodo,
  Plus,
  Search,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Clock,
  Pencil,
  Trash2,
} from 'lucide-react';

interface TodayViewProps {
  todayDate: string;
  stats: DayStats;
  todayPlan: DailyPlanItem[];
  tasks: Task[];
  categories: Category[];
  completions: Record<string, boolean>;
  onToggleComplete: (taskId: string) => void;
  onRemoveFromToday: (taskId: string) => void;
  onAddToToday: (taskId: string) => void;
  onReorderToday: (taskIds: string[]) => void;
  onAssignTimeSlot?: (taskId: string, startTime: string, durationMinutes?: number, endTime?: string, planItemId?: string) => void;
  onRemoveTimeSlot?: (planItemIdOrTaskId: string) => void;
  onTogglePlanSlotComplete?: (planItemId: string) => void;
  onOpenTaskModal: (task?: Task, defaultCategoryId?: string) => void;
  onDeleteTask: (taskId: string) => void;
  onFinishTask?: (taskId: string) => void;
  onChangeDate?: (date: string) => void;
  onOpenCategoryModal?: (category?: Category) => void;
  onOpenDeleteCategoryModal?: (category: Category) => void;
}

const TodayDropZoneContainer: React.FC<{ children: React.ReactNode; isMobileHidden: boolean }> = ({
  children,
  isMobileHidden,
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: 'today-drop-zone',
  });

  return (
    <div
      ref={setNodeRef}
      className={`md:col-span-7 space-y-4 transition-all rounded-3xl p-2 flex flex-col h-full min-h-[500px] ${
        isOver ? 'bg-theme-accent/10 ring-2 ring-theme-accent/50' : ''
      } ${isMobileHidden ? 'hidden md:flex' : 'flex'}`}
    >
      {children}
    </div>
  );
};

const BacklogDropZoneContainer: React.FC<{ children: React.ReactNode; isMobileHidden: boolean }> = ({
  children,
  isMobileHidden,
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: 'backlog-drop-zone',
  });

  return (
    <div
      ref={setNodeRef}
      className={`md:col-span-5 space-y-4 transition-all rounded-3xl p-2 flex flex-col h-full min-h-[500px] ${
        isOver ? 'bg-theme-accent-secondary/10 ring-2 ring-theme-accent-secondary/50' : ''
      } ${isMobileHidden ? 'hidden md:flex' : 'flex'}`}
    >
      {children}
    </div>
  );
};

export const TodayView: React.FC<TodayViewProps> = ({
  todayDate,
  stats,
  todayPlan,
  tasks,
  categories,
  completions,
  onToggleComplete,
  onRemoveFromToday,
  onAddToToday,
  onReorderToday,
  onAssignTimeSlot,
  onRemoveTimeSlot,
  onTogglePlanSlotComplete,
  onOpenTaskModal,
  onDeleteTask,
  onFinishTask,
  onChangeDate,
  onOpenCategoryModal,
  onOpenDeleteCategoryModal,
}) => {
  const [scheduleMode, setScheduleMode] = useState<'list' | 'timetable'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string | null>(null);
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [mobileActiveTab, setMobileActiveTab] = useState<'today' | 'backlog'>('today');
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [completedTaskForModal, setCompletedTaskForModal] = useState<Task | null>(null);
  const [isCompletionModalOpen, setIsCompletionModalOpen] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 3 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // Deduplicate tasks in today's plan by unique taskId (so multiple slots show as 1 task with multiple slot badges)
  const todayTasks = useMemo(() => {
    const seen = new Set<string>();
    const list: Task[] = [];
    todayPlan.forEach(planItem => {
      if (!seen.has(planItem.taskId)) {
        seen.add(planItem.taskId);
        const task = tasks.find(t => t.id === planItem.taskId);
        if (task) list.push(task);
      }
    });
    return list;
  }, [todayPlan, tasks]);

  const todayTaskIds = useMemo(() => todayTasks.map(t => t.id), [todayTasks]);

  // Active backlog tasks (incomplete or recurring, not archived)
  const activeBacklogTasks = tasks.filter(task => {
    const isCompletedToday = !!completions[task.id];
    const isArchived = !!task.archivedAt;
    return (task.isRecurring || !isCompletedToday) && !isArchived;
  });

  const q = searchQuery.toLowerCase().trim();

  // Tasks matching search query
  const searchMatchedTasks = activeBacklogTasks.filter(task => {
    if (!q) return true;
    const taskCat = categories.find(c => c.id === task.categoryId);
    return (
      task.title.toLowerCase().includes(q) ||
      (task.notes && task.notes.toLowerCase().includes(q)) ||
      (taskCat && taskCat.name.toLowerCase().includes(q))
    );
  });

  // Filter tasks by selected category pill (if any)
  const backlogTasks = searchMatchedTasks.filter(task =>
    selectedCategoryFilter ? task.categoryId === selectedCategoryFilter : true
  );

  // Categories to display:
  // - If category pill is selected: show that category
  // - If search query is present: show categories that match name OR have matching tasks
  // - Otherwise (default): show categories that have active backlog tasks
  const backlogByCategory = categories
    .filter(cat => {
      if (selectedCategoryFilter) {
        return cat.id === selectedCategoryFilter;
      }
      if (q) {
        const catMatches = cat.name.toLowerCase().includes(q);
        const hasMatchingTasks = searchMatchedTasks.some(t => t.categoryId === cat.id);
        return catMatches || hasMatchingTasks;
      }
      return activeBacklogTasks.some(t => t.categoryId === cat.id);
    })
    .map(cat => ({
      category: cat,
      tasks: backlogTasks.filter(t => t.categoryId === cat.id),
    }));

  const categoryPills = q
    ? categories.filter(c => c.name.toLowerCase().includes(q))
    : categories;

  const handleToggleCompleteWithConfetti = (taskId: string) => {
    const isCurrentlyCompleted = !!completions[taskId];
    onToggleComplete(taskId);

    if (!isCurrentlyCompleted) {
      const target = tasks.find(t => t.id === taskId);
      if (target && !target.isRecurring) {
        setCompletedTaskForModal(target);
        setIsCompletionModalOpen(true);
      }
    }

    const newCompletedCount = stats.completedCount + (isCurrentlyCompleted ? -1 : 1);
    if (newCompletedCount === stats.plannedCount && stats.plannedCount > 0) {
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#8b5cf6', '#10b981', '#3b82f6', '#f43f5e'],
      });
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const activeId = String(active.id);
    let targetTaskId = activeId;
    if (activeId.startsWith('backlog-')) {
      targetTaskId = activeId.replace('backlog-', '');
    } else if (activeId.startsWith('unscheduled-')) {
      targetTaskId = activeId.replace('unscheduled-', '');
    } else if (activeId.startsWith('slot-')) {
      const planItemId = activeId.replace('slot-', '');
      const existingSlot = todayPlan.find(p => p.id === planItemId);
      if (existingSlot) targetTaskId = existingSlot.taskId;
    }
    const foundTask = tasks.find(t => t.id === targetTaskId);
    if (foundTask) {
      setActiveTask(foundTask);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveTask(null);
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    // Drop onto 24h Timetable hour or half-hour slot
    if (overId.startsWith('hour-slot-')) {
      const timeSlot = overId.replace('hour-slot-', '');

      // Case A: Moving an existing scheduled slot to another hour/half-hour
      if (activeId.startsWith('slot-')) {
        const planItemId = activeId.replace('slot-', '');
        const existingSlot = todayPlan.find(p => p.id === planItemId);
        if (existingSlot && onAssignTimeSlot) {
          onAssignTimeSlot(
            existingSlot.taskId,
            timeSlot,
            existingSlot.durationMinutes || 60,
            undefined,
            planItemId
          );
        }
        return;
      }

      // Case B: Dragging from backlog, unscheduled panel, or today list
      let actualTaskId = activeId;
      if (activeId.startsWith('backlog-')) {
        actualTaskId = activeId.replace('backlog-', '');
      } else if (activeId.startsWith('unscheduled-')) {
        actualTaskId = activeId.replace('unscheduled-', '');
      }

      if (onAssignTimeSlot) {
        onAssignTimeSlot(actualTaskId, timeSlot, 60);
      }
      return;
    }

    if (activeId.startsWith('backlog-')) {
      const actualTaskId = activeId.replace('backlog-', '');
      if (overId === 'today-drop-zone' || todayTaskIds.includes(overId)) {
        onAddToToday(actualTaskId);
      }
      return;
    }

    if (overId === 'backlog-drop-zone') {
      if (activeId.startsWith('unscheduled-')) {
        const actualTaskId = activeId.replace('unscheduled-', '');
        onRemoveFromToday(actualTaskId);
        return;
      }
      if (activeId.startsWith('slot-')) {
        const planItemId = activeId.replace('slot-', '');
        if (onRemoveTimeSlot) {
          onRemoveTimeSlot(planItemId);
          return;
        }
      }
      onRemoveFromToday(activeId);
      return;
    }

    if (activeId !== overId && todayTaskIds.includes(activeId) && todayTaskIds.includes(overId)) {
      const oldIndex = todayTaskIds.indexOf(activeId);
      const newIndex = todayTaskIds.indexOf(overId);
      if (oldIndex !== -1 && newIndex !== -1) {
        const reordered = [...todayTaskIds];
        const [moved] = reordered.splice(oldIndex, 1);
        reordered.splice(newIndex, 0, moved);
        onReorderToday(reordered);
      }
    }
  };

  const toggleCategoryCollapse = (catId: string) => {
    setCollapsedCategories(prev => ({ ...prev, [catId]: !prev[catId] }));
  };

  const handlePrevDay = () => {
    if (!onChangeDate) return;
    const [y, m, day] = todayDate.split('-').map(Number);
    const d = new Date(y, m - 1, day - 1);
    onChangeDate(formatDateKey(d));
  };

  const handleNextDay = () => {
    if (!onChangeDate) return;
    const [y, m, day] = todayDate.split('-').map(Number);
    const d = new Date(y, m - 1, day + 1);
    onChangeDate(formatDateKey(d));
  };

  const isActuallyToday = todayDate === formatDateKey(new Date());

  const getBriefingData = () => {
    const remaining = Math.max(0, stats.plannedCount - stats.completedCount);
    const parsed = new Date(`${todayDate}T00:00:00`);
    const dateHeading = isActuallyToday
      ? 'Today'
      : parsed.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

    let taskBrief = '';
    if (stats.plannedCount === 0) {
      taskBrief = 'No tasks planned for this day yet. Drag items from the backlog to build your schedule.';
    } else if (remaining === 0) {
      taskBrief = `All ${stats.plannedCount} planned tasks completed.`;
    } else {
      taskBrief = `${stats.completedCount} of ${stats.plannedCount} completed · ${remaining} remaining`;
    }

    return { dateHeading, taskBrief, remaining };
  };

  const { dateHeading, taskBrief, remaining } = getBriefingData();

  return (
    <div className="flex-1 p-4 md:p-8 space-y-6 max-w-7xl mx-auto w-full">
      {/* DAILY SUMMARY HEADER */}
      <div className="bg-dark-900/90 border border-white/[0.07] rounded-2xl p-5 md:p-6 transition-colors duration-150">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1">
            <div className="flex items-center space-x-2 text-xs font-medium text-dark-400 tabular-nums">
              <span>{todayDate}</span>
              {!isActuallyToday && (
                <span className="px-1.5 py-0.5 rounded bg-white/[0.06] text-dark-300 text-[10px]">History view</span>
              )}
            </div>
            <h2 className="text-2xl font-semibold text-theme-title font-sans tracking-tight">
              {dateHeading}
            </h2>
            <p className="text-xs md:text-sm text-dark-400 font-normal max-w-xl tabular-nums">
              {taskBrief}
            </p>
            {!isActuallyToday && onChangeDate && (
              <button
                onClick={() => onChangeDate(formatDateKey(new Date()))}
                className="mt-2 inline-flex items-center space-x-1.5 px-3 py-1 rounded-lg bg-theme-accent/15 hover:bg-theme-accent/25 text-theme-accent text-xs font-medium border border-theme-accent/30 transition-colors cursor-pointer"
              >
                <span>Return to today</span>
              </button>
            )}
          </div>

          <div className="bg-dark-950/75 border border-white/[0.06] rounded-xl p-4 min-w-[240px] flex items-center space-x-4">
            <div className="flex-1 space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-dark-400 font-medium">Completion</span>
                <span className="text-theme-title font-semibold tabular-nums">{stats.percentage}%</span>
              </div>
              <div className="w-full bg-dark-800 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-theme-accent h-full rounded-full transition-all duration-300"
                  style={{ width: `${stats.percentage}%` }}
                />
              </div>
              <div className="text-[11px] text-dark-400 font-medium flex justify-between tabular-nums">
                <span>{stats.completedCount} / {stats.plannedCount} done</span>
                <span className={remaining === 0 && stats.plannedCount > 0 ? 'text-emerald-400 font-semibold' : 'text-dark-300'}>
                  {remaining} left
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex md:hidden bg-dark-900 border border-dark-800 rounded-xl p-1">
        <button
          onClick={() => setMobileActiveTab('today')}
          className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${
            mobileActiveTab === 'today'
              ? 'bg-theme-accent text-white shadow-glow-accent'
              : 'text-dark-500 hover:text-theme-title'
          }`}
        >
          Schedule ({todayTasks.length})
        </button>
        <button
          onClick={() => setMobileActiveTab('backlog')}
          className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${
            mobileActiveTab === 'backlog'
              ? 'bg-theme-accent text-white shadow-glow-accent'
              : 'text-dark-500 hover:text-theme-title'
          }`}
        >
          Backlog Bucket ({backlogTasks.length})
        </button>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start h-full">
          {/* LEFT/CENTER COLUMN: TODAY'S PLAN */}
          <TodayDropZoneContainer isMobileHidden={mobileActiveTab !== 'today'}>
            <div className="flex items-center justify-between px-1 flex-wrap gap-2">
              <div className="flex items-center space-x-2">
                <Calendar className="w-5 h-5 text-theme-accent" />
                <h3 className="text-lg font-bold text-theme-title font-sans">
                  {isActuallyToday ? "Today's Schedule" : `Schedule: ${todayDate}`}
                </h3>
                <span className="bg-dark-800 text-dark-400 text-xs font-semibold px-2 py-0.5 rounded-full">
                  {todayTasks.length}
                </span>
              </div>

              {/* View Switcher: List vs 24h Timetable */}
              <div className="flex items-center space-x-2">
                <div className="flex items-center bg-dark-900 border border-dark-800 p-0.5 rounded-xl">
                  <button
                    onClick={() => setScheduleMode('list')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                      scheduleMode === 'list'
                        ? 'bg-theme-accent text-white shadow-glow-sm'
                        : 'text-dark-400 hover:text-white'
                    }`}
                  >
                    List
                  </button>
                  <button
                    onClick={() => setScheduleMode('timetable')}
                    className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                      scheduleMode === 'timetable'
                        ? 'bg-theme-accent text-white shadow-glow-sm'
                        : 'text-dark-400 hover:text-white'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>24h Timetable</span>
                  </button>
                </div>

                <div className="flex items-center space-x-1">
                  <button
                    onClick={handlePrevDay}
                    className="p-1 rounded-lg hover:bg-dark-800 text-dark-400 hover:text-theme-title transition-colors"
                    title="Previous Day"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    onClick={handleNextDay}
                    className="p-1 rounded-lg hover:bg-dark-800 text-dark-400 hover:text-theme-title transition-colors"
                    title="Next Day"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>

            {scheduleMode === 'timetable' ? (
              <TimetableView
                todayDate={todayDate}
                todayPlan={todayPlan}
                tasks={tasks}
                categories={categories}
                completions={completions}
                onToggleComplete={handleToggleCompleteWithConfetti}
                onTogglePlanSlotComplete={onTogglePlanSlotComplete}
                onAssignTimeSlot={(taskId, startTime, durationMinutes, endTime, planItemId) => {
                  if (onAssignTimeSlot) onAssignTimeSlot(taskId, startTime, durationMinutes, endTime, planItemId);
                }}
                onRemoveFromTimeSlot={id => (onRemoveTimeSlot ? onRemoveTimeSlot(id) : onRemoveFromToday(id))}
                onOpenTaskModal={onOpenTaskModal}
                onDeleteTask={onDeleteTask}
              />
            ) : todayTasks.length === 0 ? (
              <div className="bg-dark-900/60 border border-dashed border-dark-800 rounded-3xl p-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-theme-accent/10 border border-theme-accent/20 text-theme-accent flex items-center justify-center mx-auto">
                  <ListTodo className="w-6 h-6" />
                </div>
                <h4 className="text-base font-semibold text-theme-title">No tasks scheduled for today</h4>
                <p className="text-xs text-dark-500 max-w-sm mx-auto">
                  Drag tasks from the backlog into Today's plan, or click "+ Today" on any task to get started.
                </p>
              </div>
            ) : (
              <SortableContext items={todayTaskIds} strategy={verticalListSortingStrategy}>
                <div className="space-y-2.5">
                  {todayTasks.map(task => {
                    const category = categories.find(c => c.id === task.categoryId);
                    const isCompleted = !!completions[task.id];
                    const taskSlots = todayPlan.filter(p => p.taskId === task.id && (p.startTime || p.timeSlot));
                    return (
                      <TodayTaskItem
                        timeSlots={taskSlots}
                        key={task.id}
                        task={task}
                        category={category}
                        isCompleted={isCompleted}
                        onToggleComplete={handleToggleCompleteWithConfetti}
                        onRemoveFromToday={onRemoveFromToday}
                        onEditTask={onOpenTaskModal}
                        onDeleteTask={onDeleteTask}
                      />
                    );
                  })}
                </div>
              </SortableContext>
            )}
          </TodayDropZoneContainer>

          {/* RIGHT COLUMN: BACKLOG BUCKET */}
          <BacklogDropZoneContainer isMobileHidden={mobileActiveTab !== 'backlog'}>
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center space-x-2">
                <CheckCircle2 className="w-5 h-5 text-theme-accent-secondary" />
                <h3 className="text-lg font-bold text-theme-title font-sans">Backlog Bucket</h3>
                <span className="bg-dark-800 text-dark-400 text-xs font-semibold px-2 py-0.5 rounded-full">
                  {backlogTasks.length}
                </span>
              </div>
              <div className="flex items-center space-x-2">
                {onOpenCategoryModal && (
                  <button
                    onClick={() => onOpenCategoryModal()}
                    className="flex items-center space-x-1 px-2.5 py-1.5 rounded-xl bg-dark-850 hover:bg-dark-800 text-xs text-dark-300 hover:text-white font-medium transition-colors border border-dark-750"
                    title="Add new category"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Category</span>
                  </button>
                )}
                <button
                  onClick={() => onOpenTaskModal()}
                  className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-dark-800 hover:bg-dark-750 text-xs text-theme-accent font-semibold transition-colors border border-dark-700"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Task</span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 transform -translate-y-1/2 text-dark-500" />
                <input
                  type="text"
                  placeholder="Search tasks or categories..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full bg-dark-900 border border-dark-800 rounded-xl pl-9 pr-4 py-2 text-xs text-theme-title placeholder-dark-500 focus:outline-none focus:border-theme-accent transition-colors"
                />
              </div>

              <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 scrollbar-none">
                <button
                  onClick={() => setSelectedCategoryFilter(null)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                    selectedCategoryFilter === null
                      ? 'bg-theme-accent text-white'
                      : 'bg-dark-900 text-dark-500 hover:text-white border border-dark-800'
                  }`}
                >
                  All
                </button>
                {categoryPills.map(cat => (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategoryFilter(selectedCategoryFilter === cat.id ? null : cat.id)}
                    className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors border ${
                      selectedCategoryFilter === cat.id
                        ? 'bg-dark-800 text-white border-theme-accent'
                        : 'bg-dark-900 text-dark-500 border-dark-800 hover:text-white'
                    }`}
                  >
                    <IconHelper name={cat.icon} className="w-3 h-3" style={{ color: cat.accent }} />
                    <span>{cat.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {backlogByCategory.length === 0 ? (
              <div className="bg-dark-900/60 border border-dashed border-dark-800 rounded-2xl p-6 text-center space-y-2">
                <p className="text-xs text-dark-500">
                  {searchQuery.trim()
                    ? `No tasks or categories matching "${searchQuery.trim()}".`
                    : 'No matching backlog tasks found.'}
                </p>
                <div className="flex items-center justify-center space-x-3 pt-1">
                  <button
                    onClick={() => onOpenTaskModal()}
                    className="text-xs text-theme-accent font-semibold hover:underline inline-flex items-center space-x-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create a new task</span>
                  </button>
                  {onOpenCategoryModal && (
                    <button
                      onClick={() => onOpenCategoryModal()}
                      className="text-xs text-dark-400 hover:text-white font-semibold inline-flex items-center space-x-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New category</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4 max-h-[calc(100vh-320px)] overflow-y-auto pr-1">
                {backlogByCategory.map(group => {
                  const isCollapsed = !!collapsedCategories[group.category.id];

                  return (
                    <div key={group.category.id} className="space-y-2">
                      <div className="w-full flex items-center justify-between px-2 py-1 hover:bg-dark-900/60 rounded-xl transition-colors group">
                        <button
                          type="button"
                          onClick={() => toggleCategoryCollapse(group.category.id)}
                          className="flex items-center space-x-2 text-left flex-1 min-w-0"
                        >
                          <IconHelper
                            name={group.category.icon}
                            className="w-4 h-4 flex-shrink-0"
                            style={{ color: group.category.accent }}
                          />
                          <span className="text-xs font-bold text-theme-title uppercase tracking-wider font-sans truncate">
                            {group.category.name}
                          </span>
                          <span className="text-[11px] text-dark-500 font-semibold flex-shrink-0">
                            ({group.tasks.length})
                          </span>
                        </button>

                        <div className="flex items-center space-x-1 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenTaskModal(undefined, group.category.id)}
                            className="p-1 rounded text-dark-500 hover:text-theme-title hover:bg-dark-800 transition-colors opacity-70 group-hover:opacity-100"
                            title={`Add task to ${group.category.name}`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          {onOpenCategoryModal && (
                            <button
                              type="button"
                              onClick={() => onOpenCategoryModal(group.category)}
                              className="p-1 rounded text-dark-500 hover:text-theme-title hover:bg-dark-800 transition-colors opacity-70 group-hover:opacity-100"
                              title={`Edit ${group.category.name}`}
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                          )}
                          {onOpenDeleteCategoryModal && (
                            <button
                              type="button"
                              onClick={() => onOpenDeleteCategoryModal(group.category)}
                              className="p-1 rounded text-dark-500 hover:text-rose-400 hover:bg-dark-800 transition-colors opacity-70 group-hover:opacity-100"
                              title={`Delete ${group.category.name}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleCategoryCollapse(group.category.id)}
                            className="p-1 rounded text-dark-500 hover:text-theme-title transition-colors ml-0.5"
                          >
                            {isCollapsed ? (
                              <ChevronRight className="w-4 h-4" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {!isCollapsed && (
                        <div className="pl-1">
                          {group.tasks.length > 0 ? (
                            <div className="space-y-2">
                              {group.tasks.map(task => {
                                const isScheduledToday = todayTaskIds.includes(task.id);
                                return (
                                  <BacklogTaskItem
                                    key={task.id}
                                    task={task}
                                    category={group.category}
                                    isScheduledToday={isScheduledToday}
                                    onAddToToday={onAddToToday}
                                    onEditTask={onOpenTaskModal}
                                    onDeleteTask={onDeleteTask}
                                  />
                                );
                              })}
                            </div>
                          ) : (
                            <div className="p-3 rounded-xl bg-dark-900/40 border border-dashed border-dark-800 text-xs flex items-center justify-between">
                              <span className="text-dark-500">
                                No active tasks in {group.category.name}
                              </span>
                              <button
                                onClick={() => onOpenTaskModal(undefined, group.category.id)}
                                className="text-theme-accent hover:underline font-semibold flex items-center space-x-1"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add Task</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </BacklogDropZoneContainer>
        </div>

        <DragOverlay>
          {activeTask ? (
            <DragOverlayItem
              task={activeTask}
              category={categories.find(c => c.id === activeTask.categoryId)}
            />
          ) : null}
        </DragOverlay>
      </DndContext>

      <TaskCompletionModal
        isOpen={isCompletionModalOpen}
        task={completedTaskForModal}
        category={categories.find(c => c.id === completedTaskForModal?.categoryId)}
        onClose={() => setIsCompletionModalOpen(false)}
        onKeepInBacklog={() => setIsCompletionModalOpen(false)}
        onFinishTask={(taskId) => {
          if (onFinishTask) {
            onFinishTask(taskId);
          } else {
            onDeleteTask(taskId);
          }
        }}
      />
    </div>
  );
};
