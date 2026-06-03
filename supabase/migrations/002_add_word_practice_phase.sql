alter table public.sessions
  drop constraint if exists sessions_phase_check;

alter table public.sessions
  add constraint sessions_phase_check
  check (phase in ('greeting', 'smalltalk', 'word_practice', 'lesson', 'goodbye'));
