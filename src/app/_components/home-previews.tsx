import { HomeIcon } from "@/app/_components/home-icon";

// Fictional marketing examples, never application records.
export const sampleEvents = [
  { name: "Haldi", day: "11", venue: "Morning Courtyard", time: "10:00 AM" },
  { name: "Mehendi", day: "12", venue: "Garden Pavilion", time: "4:00 PM" },
  { name: "Sangeet", day: "13", venue: "Grand Ballroom", time: "7:00 PM" },
  { name: "Wedding", day: "15", venue: "Main Mandap", time: "6:00 PM" },
  { name: "Reception", day: "16", venue: "Terrace Lawn", time: "7:30 PM" },
];

const sampleTasks = [
  {
    title: "Finalize catering menu",
    note: "Tasting notes & Jain counter",
    person: "Neha",
    initials: "N",
    priority: "High",
  },
  {
    title: "Confirm Sangeet music",
    note: "DJ playlist & family performances",
    person: "Aarav",
    initials: "A",
    priority: "Medium",
  },
  {
    title: "Review venue decorations",
    note: "Courtyard florals & lighting",
    person: "Meera",
    initials: "M",
    priority: "Medium",
  },
];

export function SampleLabel() {
  return (
    <span className="text-muted inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.12em] uppercase">
      <span aria-hidden="true" className="bg-clay h-1 w-1 rounded-full" />
      Sample preview
    </span>
  );
}

function TaskMark({ complete = false }: { complete?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border ${complete ? "border-forest bg-forest text-white" : "border-line bg-white"}`}
    >
      {complete && <HomeIcon name="check" className="h-3 w-3" />}
    </span>
  );
}

export function WorkspacePreview() {
  return (
    <div className="relative lg:ml-2">
      <div className="mb-3 flex justify-end">
        <SampleLabel />
      </div>
      <div className="preview-card overflow-hidden shadow-[0_16px_60px_-20px_#26352f25]">
        <div className="flex min-h-[355px] sm:min-h-[390px]">
          <aside
            aria-label="Example workspace navigation"
            className="border-line bg-linen/60 hidden w-[150px] shrink-0 flex-col border-r p-4 xl:flex"
          >
            <p className="text-muted mb-2 text-[9px] tracking-[0.16em]">
              WEDDING WORKSPACE
            </p>
            <p className="font-display text-forest text-xl">Aarav & Meera</p>
            <p className="text-clay-dark mt-1 text-[10px]">15 February 2027</p>
            <div className="mt-7 space-y-1.5">
              {(
                [
                  ["grid", "Dashboard"],
                  ["calendar", "Events"],
                  ["tasks", "Tasks"],
                  ["guests", "Guests"],
                  ["wallet", "Expenses"],
                ] as const
              ).map(([icon, label], i) => (
                <div
                  key={label}
                  className={`flex items-center gap-2 rounded-md px-2 py-2.5 text-[11px] ${i === 0 ? "bg-sage text-forest" : "text-muted"}`}
                >
                  <HomeIcon name={icon} className="h-3.5 w-3.5" />
                  {label}
                </div>
              ))}
            </div>
            <div className="border-line mt-auto flex items-center gap-2 border-t pt-4">
              <span className="bg-forest flex h-6 w-6 items-center justify-center rounded-full text-[8px] text-white">
                AM
              </span>
              <span className="text-muted text-[10px]">Our celebration</span>
            </div>
          </aside>
          <div className="min-w-0 flex-1 p-5 sm:p-6">
            <div className="border-line mb-5 flex items-start justify-between gap-2 border-b pb-5">
              <div>
                <p className="text-clay-dark mb-1 text-[10px] xl:hidden">
                  AARAV & MEERA · 15 FEB 2027
                </p>
                <h2 className="font-display text-forest text-[25px] leading-tight">
                  Celebration overview
                </h2>
                <p className="text-muted mt-2 text-[10px] sm:text-[11px]">
                  Jaipur · 5 ceremonies · One beautiful celebration
                </p>
              </div>
              <span className="bg-sage/60 text-forest flex h-8 w-8 shrink-0 items-center justify-center rounded-full">
                <HomeIcon name="heart" className="h-4 w-4" />
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="border-line bg-linen/50 rounded-lg border p-3">
                <HomeIcon
                  name="calendar"
                  className="text-clay-dark mb-3 h-4 w-4"
                />
                <p className="text-muted text-[9px] tracking-wider uppercase">
                  Up next
                </p>
                <p className="font-display mt-1 text-2xl">Mehendi</p>
                <p className="text-muted mt-1 text-[10px]">
                  12 Feb · Garden Pavilion
                </p>
              </div>
              <div className="border-line bg-sage/35 rounded-lg border p-3">
                <HomeIcon name="guests" className="text-forest mb-3 h-4 w-4" />
                <p className="text-muted text-[9px] tracking-wider uppercase">
                  Wedding RSVPs
                </p>
                <p className="font-display mt-1 text-2xl">248</p>
                <p className="text-muted mt-1 text-[10px]">
                  confirmed attendees
                </p>
              </div>
            </div>
            <div className="mt-5">
              <p className="text-muted mb-3 text-[9px] tracking-wider uppercase">
                A little closer to the big day
              </p>
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-[11px]">
                  <TaskMark />
                  Finalize catering menu
                  <span className="bg-peach text-clay-dark ml-auto rounded px-1.5 py-0.5 text-[9px]">
                    High
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <TaskMark complete />
                  <span className="text-muted line-through">
                    Send wedding invitations
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="border-line absolute -top-5 -right-3 hidden items-center gap-3 rounded-xl border bg-white p-3 shadow-[0_8px_28px_-12px_#26352f35] lg:flex xl:-right-5">
        <span className="bg-peach/60 text-clay-dark rounded-lg p-2">
          <HomeIcon name="calendar" className="h-4 w-4" />
        </span>
        <div>
          <p className="text-muted text-[9px] tracking-wider uppercase">
            A celebration to remember
          </p>
          <p className="mt-1 text-xs font-semibold">12 Feb · Mehendi</p>
        </div>
      </div>
      <div className="border-line absolute -bottom-5 -left-5 hidden items-center gap-3 rounded-xl border bg-white px-4 py-3 shadow-[0_8px_28px_-12px_#26352f35] lg:flex">
        <span className="bg-sage/60 text-forest rounded-lg p-2">
          <HomeIcon name="guests" className="h-5 w-5" />
        </span>
        <div>
          <p className="text-muted text-[9px] tracking-wider uppercase">
            Your people, coming together
          </p>
          <p className="mt-1 text-xs font-semibold">248 confirmed attendees</p>
        </div>
      </div>
    </div>
  );
}

export function FamilyTasks() {
  return (
    <div className="preview-card p-5 sm:p-7">
      <div className="border-line mb-2 flex items-center justify-between gap-3 border-b pb-5">
        <h3 className="text-base font-semibold">Shared family tasks</h3>
        <SampleLabel />
      </div>
      <ul className="divide-line divide-y">
        {sampleTasks.map((task, i) => (
          <li
            key={task.title}
            className="flex items-start gap-3 py-5 last:pb-1"
          >
            <span className="mt-1">
              <TaskMark />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{task.title}</p>
              <p className="text-muted mt-1 text-xs leading-relaxed">
                {task.note}
              </p>
              <span
                className={`mt-2 inline-flex rounded px-1.5 py-0.5 text-[10px] ${i === 0 ? "bg-peach text-clay-dark" : "bg-linen text-muted"}`}
              >
                {task.priority} priority
              </span>
            </div>
            <span className="bg-sage/40 flex items-center gap-1.5 rounded-full py-1 pr-2.5 pl-1 text-[11px]">
              <span
                aria-hidden="true"
                className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[9px]"
              >
                {task.initials}
              </span>
              {task.person}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function GuestPreview() {
  return (
    <div className="preview-card overflow-hidden">
      <div className="border-line flex flex-wrap items-center justify-between gap-6 border-b p-5 sm:p-7">
        <div className="flex gap-8 sm:gap-12">
          <div>
            <p className="text-muted text-[10px] tracking-wider uppercase">
              Invited people
            </p>
            <p className="font-display mt-1 text-4xl">426</p>
          </div>
          <div className="border-line border-l pl-8 sm:pl-12">
            <p className="text-muted text-[10px] tracking-wider uppercase">
              Confirmed attendees
            </p>
            <p className="font-display mt-1 text-4xl">248</p>
          </div>
        </div>
        <SampleLabel />
      </div>
      <div
        className="overflow-x-auto"
        tabIndex={0}
        role="region"
        aria-label="Sample guest list"
      >
        <table className="w-full min-w-[440px] text-left text-xs">
          <caption className="sr-only">
            Fictional household invitations with one RSVP for the whole wedding
          </caption>
          <thead className="bg-linen text-muted text-[9px] tracking-wider uppercase">
            <tr>
              <th scope="col" className="px-5 py-4 font-semibold sm:px-7">
                Household
              </th>
              <th scope="col" className="px-3 py-4 font-semibold">
                Allowance
              </th>
              <th scope="col" className="px-3 py-4 font-semibold">
                Attending
              </th>
              <th scope="col" className="px-3 py-4 font-semibold">
                RSVP
              </th>
            </tr>
          </thead>
          <tbody className="divide-line divide-y">
            {[
              {
                name: "Sharma family",
                allowed: "1 + 3",
                count: "4",
                status: "Accepted",
              },
              {
                name: "Kapoor household",
                allowed: "1 + 2",
                count: "2",
                status: "Accepted",
              },
              {
                name: "Rao & Priya",
                allowed: "1 + 1",
                count: "—",
                status: "Pending",
              },
            ].map((guest) => (
              <tr key={guest.name}>
                <th scope="row" className="px-5 py-5 font-normal sm:px-7">
                  {guest.name}
                </th>
                <td className="text-muted px-3 py-5">{guest.allowed}</td>
                <td className="px-3 py-5">{guest.count}</td>
                <td className="px-3 py-5">
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] ${guest.status === "Accepted" ? "bg-sage/65 text-forest" : "border-line bg-linen text-muted border"}`}
                  >
                    {guest.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-line text-muted border-t px-5 py-3 text-[10px] leading-relaxed sm:px-7">
        Invited people includes companions. Each household responds once for the
        whole wedding.
      </p>
    </div>
  );
}
