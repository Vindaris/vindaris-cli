// A fictional company for `vindaris demo`. Dates are relative to today so the
// demo always looks current. Every name is invented.

export function demoInput(now = Date.now()) {
  const d = (days) => new Date(now - days * 86400000).toISOString().slice(0, 10);
  const ahead = (days) => new Date(now + days * 86400000).toISOString().slice(0, 10);
  const start = d(150);
  const due = ahead(60);

  const task = (id, title, status, assignee, updated, parent, container) => ({
    id, title, status, assignee, updatedAt: d(updated), createdAt: d(updated + 20), container,
    ...(status === 'Done' ? { completedAt: d(updated) } : {}),
    ...(parent ? { parent } : {}),
  });

  return {
    company: 'Northwind Physio Software (fictional demo)',
    sources: [{ name: 'Notion', what: 'Company goals page' }, { name: 'Jira', what: 'APP, GROW, PLAT' }],
    strategy: [{ id: 'str_1', title: 'Lead physio practice software in Germany and Austria', owner: 'Lena Fischer' }],
    goals: [
      { id: 'goal_at', title: 'Win the Austrian market', owner: 'Lena Fischer', dueDate: due, parent: 'str_1' },
      { id: 'goal_mobile', title: 'Make the app work on mobile', owner: 'Ali Kaya', dueDate: due, parent: 'str_1' },
      { id: 'goal_churn', title: 'Keep the clinics we win', owner: 'Lena Fischer', dueDate: due, parent: 'str_1' },
      { id: 'goal_team', title: 'Hire the support team for Vienna', owner: 'Lena Fischer', dueDate: due, parent: 'str_1' },
    ],
    kpis: [
      { id: 'kpi_clinics', title: 'Paying clinics in Austria', startValue: 40, currentValue: 85, targetValue: 300, startDate: start, dueDate: due, owner: 'Lena Fischer', parent: 'goal_at' },
      { id: 'kpi_wau', title: 'Weekly active mobile users', startValue: 0, currentValue: 3100, targetValue: 5000, startDate: start, dueDate: due, owner: 'Ali Kaya', parent: 'goal_mobile' },
      { id: 'kpi_nrr', title: 'Net revenue retention', startValue: 98, targetValue: 110, startDate: start, dueDate: due, owner: 'Lena Fischer', parent: 'goal_churn' },
    ],
    projects: [
      { id: 'GROW-1', title: 'Austrian partner program', owner: 'Lena Fischer', parent: 'kpi_clinics' },
      { id: 'APP-1', title: 'Native mobile app', owner: 'Ali Kaya', parent: 'kpi_wau' },
      { id: 'GROW-2', title: 'Clinic health score', owner: 'Mara Weiss', parent: 'kpi_nrr' },
      { id: 'PLAT-88', title: 'Multi-tenant billing rebuild', owner: 'Jonas Brandt' },
    ],
    tasks: [
      task('GROW-11', 'Shortlist 20 partner agencies in Vienna', 'Done', 'Mara Weiss', 52, 'GROW-1', 'GROW'),
      task('GROW-12', 'Partner contract template', 'Done', 'Mara Weiss', 47, 'GROW-1', 'GROW'),
      task('GROW-14', 'Partner onboarding webinar', 'To Do', 'Mara Weiss', 44, 'GROW-1', 'GROW'),
      task('GROW-15', 'Austrian pricing page', 'To Do', 'Mara Weiss', 41, 'GROW-1', 'GROW'),
      task('APP-21', 'Offline appointment list', 'In Progress', 'Ali Kaya', 2, 'APP-1', 'APP'),
      task('APP-22', 'Push reminders for patients', 'In Review', 'Sven Ott', 1, 'APP-1', 'APP'),
      task('APP-23', 'Mobile login with passkeys', 'Done', 'Sven Ott', 9, 'APP-1', 'APP'),
      task('APP-24', 'Crash reporting', 'Done', 'Ali Kaya', 15, 'APP-1', 'APP'),
      task('APP-25', 'App Store screenshots', 'To Do', 'Ali Kaya', 3, 'APP-1', 'APP'),
      task('GROW-31', 'Define clinic health signals', 'In Progress', 'Mara Weiss', 6, 'GROW-2', 'GROW'),
      task('GROW-32', 'Churn interview script', 'Done', 'Mara Weiss', 12, 'GROW-2', 'GROW'),
      task('PLAT-201', 'Split invoices per tenant', 'In Progress', 'Jonas Brandt', 1, 'PLAT-88', 'PLAT'),
      task('PLAT-202', 'Migrate legacy billing tables', 'In Progress', 'Jonas Brandt', 2, 'PLAT-88', 'PLAT'),
      task('PLAT-203', 'Tax rules per country', 'To Do', 'Eva Lang', 4, 'PLAT-88', 'PLAT'),
      task('PLAT-204', 'Billing admin screens', 'In Progress', 'Eva Lang', 3, 'PLAT-88', 'PLAT'),
      task('PLAT-205', 'Dunning emails', 'To Do', 'Eva Lang', 5, 'PLAT-88', 'PLAT'),
      task('PLAT-210', 'Upgrade Postgres to 17', 'Done', 'Jonas Brandt', 8, null, 'PLAT'),
      task('PLAT-211', 'Flaky test cleanup', 'In Progress', 'Sven Ott', 2, null, 'PLAT'),
      task('PLAT-212', 'Rewrite admin dashboard charts', 'In Progress', 'Eva Lang', 1, null, 'PLAT'),
    ],
    links: [
      { from: 'PLAT-88', to: 'goal_at', confidence: 0.5, reason: 'Country tax rules may be needed for Austria' },
    ],
  };
}
