import React from 'react';
import { Plus, FolderPlus, LogOut } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { BrandLogo } from '../common/BrandLogo';
import type { DayStats } from '../../types';

interface HeaderProps {
  stats: DayStats;
  onOpenNewTaskModal: () => void;
  onOpenNewCategoryModal: () => void;
  currentView: string;
}

export const Header: React.FC<HeaderProps> = ({
  stats,
  onOpenNewTaskModal,
  onOpenNewCategoryModal,
  currentView,
}) => {
  const { user, logout } = useAuth();
  const formattedDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const getViewTitle = () => {
    switch (currentView) {
      case 'today': return 'Today';
      case 'tasks': return 'Backlog & Tasks';
      case 'gym': return 'Gym Room';
      case 'study': return 'Study Room';
      case 'progress': return 'Analytics';
      case 'history': return 'History';
      case 'settings': return 'Settings';
      default: return currentView;
    }
  };

  return (
    <header className="relative z-20 flex-shrink-0 bg-dark-950/85 backdrop-blur-md border-b border-white/[0.06] px-4 md:px-8 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center space-x-3">
        <BrandLogo size={34} className="md:hidden flex-shrink-0" />
        <div>
          <div className="text-[11px] font-medium text-dark-400 tabular-nums">
            {formattedDate}
          </div>
          <h2 className="text-lg font-semibold tracking-tight text-theme-title font-sans mt-0.5">
            {getViewTitle()}
          </h2>
        </div>
      </div>

      <div className="flex items-center space-x-2.5">
        {currentView !== 'today' && stats.plannedCount > 0 && (
          <div className="hidden sm:flex items-center space-x-3 bg-dark-900/90 border border-white/[0.07] rounded-xl px-3.5 py-1.5">
            <div className="text-right">
              <div className="text-[10px] text-dark-400 font-medium">Daily target</div>
              <div className="text-xs font-semibold text-theme-title tabular-nums">
                {stats.completedCount} / {stats.plannedCount}
              </div>
            </div>
            <div className="relative w-8 h-8 flex items-center justify-center">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                <path
                  className="text-dark-800"
                  strokeWidth="3.5"
                  stroke="currentColor"
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
                <path
                  className="text-theme-accent transition-all duration-300 ease-out"
                  strokeDasharray={`${stats.percentage}, 100`}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  stroke="currentColor"
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
              </svg>
              <span className="absolute text-[9px] font-semibold text-theme-title tabular-nums">{stats.percentage}%</span>
            </div>
          </div>
        )}

        <button
          onClick={onOpenNewCategoryModal}
          className="hidden lg:flex items-center space-x-1.5 px-3 py-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-dark-300 hover:text-theme-title border border-white/[0.08] text-xs font-medium transition-colors duration-150 cursor-pointer"
        >
          <FolderPlus className="w-3.5 h-3.5 text-dark-400" />
          <span>Category</span>
        </button>

        <button
          onClick={onOpenNewTaskModal}
          className="flex items-center space-x-1.5 px-3.5 py-2 rounded-lg bg-theme-accent hover:bg-theme-accent/90 text-white text-xs font-semibold transition-colors duration-150 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New task</span>
        </button>

        {user && (
          <button
            onClick={logout}
            className="md:hidden flex items-center justify-center w-9 h-9 rounded-xl bg-dark-900 hover:bg-dark-850 border border-dark-800 hover:border-red-500/30 text-dark-400 hover:text-red-400 transition-colors flex-shrink-0"
            title={`Log Out (${user.name})`}
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>
    </header>
  );
};
