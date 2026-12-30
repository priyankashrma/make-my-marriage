import type { Metadata } from "next";
import Link from "next/link";

import { HomeHeader } from "@/app/_components/home-header";
import { HomeIcon } from "@/app/_components/home-icon";
import {
  FamilyTasks,
  GuestPreview,
  SampleLabel,
  sampleEvents,
  WorkspacePreview,
} from "@/app/_components/home-previews";

export const metadata: Metadata = {
  title: "Make My Marriage — Your wedding, beautifully organized",
  description:
    "One shared space for your Indian wedding. Plan ceremonies, coordinate family tasks, record agreed costs, and bring your guests together.",
};

function StartPlanning({ arrow = false }: { arrow?: boolean }) {
  return (
    <Link href="/register" prefetch={false} className="button-primary">
      Start Planning{arrow && <HomeIcon name="arrow" className="h-4 w-4" />}
    </Link>
  );
}

export default function Home() {
  return (
    <>
      <HomeHeader />
      <main id="main-content">
        <section
          aria-labelledby="hero-heading"
          className="page-width grid items-center gap-12 pt-12 pb-16 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14 lg:pt-24 lg:pb-28"
        >
          <div>
            <p className="eyebrow mb-6 inline-flex items-center gap-2">
              <span
                aria-hidden="true"
                className="bg-clay h-1 w-1 rounded-full"
              />
              Made for modern Indian weddings
            </p>
            <h1
              id="hero-heading"
              className="font-display text-forest text-[44px] leading-[1.07] tracking-[-0.035em] sm:text-[56px] lg:text-[62px]"
            >
              Your wedding,
              <br />
              beautifully
              <br className="hidden lg:block" /> organized.
            </h1>
            <p className="text-muted mt-6 max-w-[440px] text-[15px] leading-[1.9] sm:text-base">
              Plan your celebrations, coordinate your family, manage guests, and
              bring every important detail together in one thoughtfully designed
              space.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <StartPlanning />
              <a href="#features" className="button-secondary">
                Explore the Experience
              </a>
            </div>
            <p className="text-muted mt-5 text-[11px]">
              One wedding. Your people. Everything together.
            </p>
          </div>
          <WorkspacePreview />
        </section>

        <section
          id="features"
          aria-labelledby="planning-heading"
          className="section-band"
        >
          <div className="page-width">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="eyebrow">Connected planning</p>
                <h2 id="planning-heading" className="section-title">
                  Every detail, finally in its place.
                </h2>
                <p className="section-copy">
                  From the first Haldi to the last dance, keep your ceremonies,
                  tasks, and agreed vendor costs together.
                </p>
              </div>
              <SampleLabel />
            </div>
            <ol
              aria-label="Sample wedding celebration timeline"
              className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
            >
              {sampleEvents.map((event) => (
                <li
                  key={event.name}
                  className={`rounded-xl border p-5 ${event.name === "Wedding" ? "border-forest bg-forest text-white" : "border-line bg-white"}`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-[10px] font-semibold tracking-wider ${event.name === "Wedding" ? "text-sage" : "text-clay-dark"}`}
                    >
                      {event.day} FEB
                    </span>
                    {event.name === "Wedding" && (
                      <HomeIcon name="heart" className="h-3.5 w-3.5" />
                    )}
                  </div>
                  <h3 className="font-display mt-4 text-[26px]">
                    {event.name}
                  </h3>
                  <p
                    className={`mt-2 text-[11px] ${event.name === "Wedding" ? "text-white/75" : "text-muted"}`}
                  >
                    {event.venue}
                  </p>
                  <p
                    className={`mt-1 text-[10px] ${event.name === "Wedding" ? "text-white/75" : "text-muted"}`}
                  >
                    {event.time}
                  </p>
                </li>
              ))}
            </ol>
            <div className="mt-5 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
              <div className="preview-card p-5 sm:p-7">
                <div className="mb-6 flex items-center justify-between gap-3">
                  <h3 className="text-base font-semibold">
                    A plan for every celebration
                  </h3>
                  <HomeIcon name="tasks" className="text-muted h-5 w-5" />
                </div>
                <ul className="divide-line divide-y">
                  {[
                    {
                      title: "Book floral decor for Haldi",
                      status: "Completed",
                      done: true,
                    },
                    {
                      title: "Confirm sound & lighting for Sangeet",
                      status: "In progress",
                      done: false,
                    },
                    {
                      title: "Finalize the wedding menu",
                      status: "To do",
                      done: false,
                    },
                  ].map((task) => (
                    <li
                      key={task.title}
                      className="flex items-center gap-3 py-4 first:pt-0 last:pb-0"
                    >
                      <span
                        aria-hidden="true"
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${task.done ? "border-forest bg-forest text-white" : "border-line"}`}
                      >
                        {task.done && (
                          <HomeIcon name="check" className="h-3 w-3" />
                        )}
                      </span>
                      <p
                        className={`flex-1 text-xs leading-relaxed sm:text-sm ${task.done ? "text-muted line-through" : ""}`}
                      >
                        {task.title}
                      </p>
                      <span
                        className={`shrink-0 rounded-full px-2 py-1 text-[9px] sm:text-[10px] ${task.done ? "bg-sage/65" : "bg-linen text-muted"}`}
                      >
                        {task.status}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="preview-card p-5 sm:p-7">
                <p className="text-muted text-[10px] tracking-wider uppercase">
                  Agreed-cost summary
                </p>
                <p className="font-display mt-2 text-[38px] leading-none">
                  ₹42,80,000
                </p>
                <dl className="border-line mt-5 space-y-3 border-t pt-5 text-xs">
                  {[
                    ["Venue", "₹24,50,000"],
                    ["Catering", "₹11,20,000"],
                    ["Decor & production", "₹7,10,000"],
                  ].map(([label, amount]) => (
                    <div key={label} className="flex justify-between gap-3">
                      <dt className="text-muted">{label}</dt>
                      <dd className="font-semibold">{amount}</dd>
                    </div>
                  ))}
                </dl>
                <p className="border-line text-muted mt-5 border-t pt-3 text-[10px]">
                  Agreed service costs, all in one place.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="family-heading"
          className="page-width section-space grid items-center gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20"
        >
          <div>
            <p className="eyebrow">Family collaboration</p>
            <h2 id="family-heading" className="section-title max-w-sm">
              Planning is better together.
            </h2>
            <p className="section-copy">
              A little help from the people who know you best. Assign tasks to
              your family organizers, set priorities, and give every detail a
              person to look after it.
            </p>
            <p className="text-muted mt-7 flex items-start gap-3 text-xs leading-relaxed">
              <HomeIcon
                name="shield"
                className="text-forest h-5 w-5 shrink-0"
              />
              Admins and Managers. One shared wedding workspace.
            </p>
          </div>
          <FamilyTasks />
        </section>

        <section aria-labelledby="guests-heading" className="section-band">
          <div className="page-width">
            <div className="max-w-xl">
              <p className="eyebrow">Guest management</p>
              <h2 id="guests-heading" className="section-title">
                Your people, all in one place.
              </h2>
              <p className="section-copy">
                Send personal invitations, keep track of every household, and
                let guests RSVP for your wedding without creating an account.
              </p>
            </div>
            <div className="mt-10 grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
              <GuestPreview />
              <div className="preview-card p-6 text-center shadow-[0_12px_36px_-24px_#26352f40] sm:p-8">
                <SampleLabel />
                <p className="eyebrow mt-6 !text-[9px]">
                  A personal invitation
                </p>
                <h3 className="font-display mt-3 text-3xl">Aarav & Meera</h3>
                <p className="text-muted mt-2 text-[11px]">
                  15 February 2027 · Jaipur
                </p>
                <div className="bg-line my-6 h-px" />
                <p className="font-display text-xl">
                  We can’t wait to celebrate with you.
                </p>
                <p className="text-muted mt-3 text-xs leading-relaxed">
                  Sharma family · You and up to 3 companions
                </p>
                <div className="border-line bg-linen/60 mt-5 flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs">
                  <span>Wedding RSVP</span>
                  <span className="text-forest flex items-center gap-1.5">
                    <HomeIcon name="check" className="h-3.5 w-3.5 shrink-0" />
                    Accepted · 4 attending
                  </span>
                </div>
                <p className="text-muted mt-4 text-[10px]">
                  One response for your whole household.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section
          id="how-it-works"
          aria-labelledby="steps-heading"
          className="page-width section-space"
        >
          <div className="text-center">
            <p className="eyebrow">How it works</p>
            <h2 id="steps-heading" className="section-title">
              A beautiful beginning. A simpler plan.
            </h2>
          </div>
          <ol className="mt-12 grid gap-8 md:grid-cols-3 md:gap-12">
            {[
              {
                title: "Make it yours",
                copy: "Create your wedding workspace with your names, date, and city.",
              },
              {
                title: "Bring your people together",
                copy: "Invite family organizers and share the tasks, events, and agreed costs.",
              },
              {
                title: "Let the celebrations begin",
                copy: "Invite guests, collect household RSVPs, and share your published wedding website.",
              },
            ].map((step, i) => (
              <li
                key={step.title}
                className="border-line relative border-t pt-6"
              >
                <span className="font-display text-clay-dark text-3xl">
                  0{i + 1}
                </span>
                <h3 className="mt-4 text-base font-semibold">{step.title}</h3>
                <p className="text-muted mt-3 max-w-sm text-sm leading-7">
                  {step.copy}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section
          id="wedding-websites"
          aria-labelledby="website-heading"
          className="section-band"
        >
          <div className="page-width grid items-center gap-10 lg:grid-cols-2 lg:gap-20">
            <div>
              <p className="eyebrow">Wedding websites</p>
              <h2 id="website-heading" className="section-title max-w-md">
                Your celebration.
                <br />A place to share it.
              </h2>
              <p className="section-copy">
                Choose a thoughtfully designed theme and share the details that
                matter: your date, ceremonies, venues, and a YouTube livestream.
              </p>
              <p className="text-muted mt-4 text-sm leading-7">
                Publish when you’re ready. Your guest RSVPs and private photos
                stay separate from your public wedding website.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {["Classic", "Royal", "Modern"].map((theme) => (
                  <span
                    key={theme}
                    className="border-line text-muted rounded-full border px-4 py-1.5 text-[11px]"
                  >
                    {theme}
                  </span>
                ))}
              </div>
            </div>
            <div className="border-line overflow-hidden rounded-xl border bg-white shadow-[0_12px_36px_-24px_#26352f40]">
              <div className="border-line flex items-center justify-between border-b px-4 py-3">
                <span aria-hidden="true" className="flex gap-1.5">
                  <i className="bg-line h-1.5 w-1.5 rounded-full" />
                  <i className="bg-line h-1.5 w-1.5 rounded-full" />
                  <i className="bg-line h-1.5 w-1.5 rounded-full" />
                </span>
                <SampleLabel />
                <span className="text-muted text-[9px]">Classic</span>
              </div>
              <div className="border-line bg-ivory relative m-4 border px-5 py-12 text-center sm:m-6">
                <div
                  aria-hidden="true"
                  className="border-clay/40 text-clay-dark mx-auto mb-5 flex h-10 w-10 items-center justify-center rounded-full border"
                >
                  <HomeIcon name="heart" className="h-4 w-4" />
                </div>
                <p className="text-clay-dark text-[9px] tracking-[0.2em] uppercase">
                  Together with our families
                </p>
                <h3 className="font-display text-forest mt-4 text-[42px] leading-tight">
                  Aarav & Meera
                </h3>
                <p className="text-muted mt-3 text-xs">
                  15 February 2027 · Jaipur, India
                </p>
                <div
                  aria-hidden="true"
                  className="bg-clay/50 mx-auto my-6 h-px w-12"
                />
                <p className="font-display text-lg">
                  A lifetime of together, starting here.
                </p>
                <div className="text-muted mt-6 flex justify-center gap-5 text-[9px] tracking-wider uppercase">
                  <span>Our celebrations</span>
                  <span>Venues & directions</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          aria-label="Privacy and sharing"
          className="page-width section-space grid gap-4 md:grid-cols-3"
        >
          {(
            [
              {
                icon: "shield",
                title: "You choose when to publish",
                copy: "Your wedding website stays private until you publish it. After publishing, saved public details update on your site.",
              },
              {
                icon: "link",
                title: "A personal link for every household",
                copy: "Guests respond through their own invitation link, with a companion allowance and one wedding-wide RSVP. No guest account needed.",
              },
              {
                icon: "photos",
                title: "Memories, shared privately",
                copy: "Separate viewing and upload links keep your gallery private. Share photos by link or QR code, and rotate links when needed.",
              },
            ] as const
          ).map((item) => (
            <article
              key={item.title}
              className="border-line rounded-xl border bg-white p-6"
            >
              <span className="border-line bg-linen text-forest inline-flex rounded-lg border p-2.5">
                <HomeIcon name={item.icon} />
              </span>
              <h2 className="mt-5 text-[15px] leading-6 font-semibold">
                {item.title}
              </h2>
              <p className="text-muted mt-3 text-xs leading-6">{item.copy}</p>
            </article>
          ))}
        </section>

        <section
          aria-labelledby="start-heading"
          className="border-line bg-sage/25 border-y px-6 py-16 text-center sm:py-20"
        >
          <p className="eyebrow">Less scattered. More together.</p>
          <h2
            id="start-heading"
            className="font-display mx-auto mt-5 max-w-2xl text-[38px] leading-[1.15] tracking-tight sm:text-5xl"
          >
            Your wedding deserves
            <br className="hidden sm:block" /> a beautiful plan.
          </h2>
          <p className="text-muted mt-5 text-sm leading-7">
            Make room for the moments. We’ll help you organize the details.
          </p>
          <div className="mt-8">
            <StartPlanning arrow />
          </div>
        </section>
      </main>
      <footer className="page-width flex flex-col items-start justify-between gap-5 py-9 sm:flex-row sm:items-center">
        <div>
          <Link href="/" className="font-display text-2xl tracking-tight">
            Make My Marriage<span className="text-clay">.</span>
          </Link>
          <p className="text-muted mt-2 text-[11px]">
            Calm, thoughtful planning for modern Indian weddings.
          </p>
        </div>
        <a
          href="#main-content"
          className="nav-link flex items-center gap-2 !text-xs"
        >
          Back to top <span aria-hidden="true">↑</span>
        </a>
      </footer>
    </>
  );
}
