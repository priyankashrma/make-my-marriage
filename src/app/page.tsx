export default function Home() {
  return (
    <main className="min-h-screen bg-[#F8F5EC] text-[#17372B]">
      <div className="mx-auto flex min-h-screen max-w-5xl items-center px-6 py-16">
        <section className="max-w-2xl">
          <p className="mb-5 text-xs font-bold tracking-[0.24em] text-[#5F765E] uppercase">
            Make My Marriage
          </p>
          <h1 className="max-w-xl text-5xl leading-[1.05] font-semibold tracking-tight sm:text-6xl">
            A thoughtful foundation for wedding planning.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-[#4E6258]">
            The production scaffold is ready for the wedding workspace,
            organizer tools, guest experiences, and private media platform.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <span className="rounded-full border border-[#C9D1C2] bg-white/70 px-4 py-2 text-sm font-medium">
              Next.js App Router
            </span>
            <span className="rounded-full border border-[#C9D1C2] bg-white/70 px-4 py-2 text-sm font-medium">
              TypeScript
            </span>
            <span className="rounded-full border border-[#C9D1C2] bg-white/70 px-4 py-2 text-sm font-medium">
              Tailwind CSS
            </span>
          </div>
        </section>
      </div>
    </main>
  );
}
