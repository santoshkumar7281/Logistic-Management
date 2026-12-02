import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

const TONE_MAP = {
  blue: 'bg-gradient-to-br from-blue-50 to-cyan-50 text-blue-600 ring-1 ring-blue-200/60',
  emerald: 'bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-600 ring-1 ring-emerald-200/60',
  amber: 'bg-gradient-to-br from-amber-50 to-orange-50 text-amber-600 ring-1 ring-amber-200/60',
  rose: 'bg-gradient-to-br from-rose-50 to-pink-50 text-rose-600 ring-1 ring-rose-200/60',
  indigo: 'bg-gradient-to-br from-indigo-50 to-blue-50 text-indigo-600 ring-1 ring-indigo-200/60',
  slate: 'bg-gradient-to-br from-slate-100 to-slate-200/70 text-slate-700 ring-1 ring-slate-200',
};

const TOP_ACCENT_MAP = {
  blue: 'from-blue-500 via-sky-400 to-cyan-400',
  emerald: 'from-emerald-500 via-teal-400 to-cyan-400',
  amber: 'from-amber-500 via-orange-400 to-yellow-400',
  rose: 'from-rose-500 via-pink-500 to-orange-400',
  indigo: 'from-indigo-500 via-blue-500 to-cyan-400',
  slate: 'from-slate-500 via-slate-400 to-sky-400',
};

export default function StatCard({ title, value, subtitle, icon: Icon, tone = 'blue', badgeText }) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={reduceMotion ? undefined : { y: -3, transition: { duration: 0.18 } }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      className="card-surface group relative overflow-hidden p-5 transition hover:border-blue-300/70 hover:shadow-lg"
    >
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r ${TOP_ACCENT_MAP[tone] || TOP_ACCENT_MAP.blue} opacity-75`}
      />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold uppercase tracking-wider text-slate-500">
            {title}
          </p>
          <p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">{value}</p>
          {(subtitle || badgeText) && (
            <div className="mt-1.5 flex items-center gap-2">
              {badgeText && (
                <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  {badgeText}
                </span>
              )}
              {subtitle && <span className="truncate text-xs text-slate-500">{subtitle}</span>}
            </div>
          )}
        </div>
        {Icon && (
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 ${TONE_MAP[tone] || TONE_MAP.blue}`}
          >
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </motion.div>
  );
}
