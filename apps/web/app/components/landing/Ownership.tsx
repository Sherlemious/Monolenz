const POINTS = [
  {
    title: 'Hide any entry',
    body: 'Keep a job or project in your profile without showing it on your public page.',
  },
  {
    title: 'Go back to any version',
    body: 'Every save is kept. Look at an earlier one and restore it if you liked it better.',
  },
  {
    title: 'Take everything with you',
    body: 'Export your profile in the open JSON Resume format, or download all your data as one file.',
  },
  {
    title: 'No tracking cookies',
    body: 'We set one cookie, to keep you signed in. Visitors to your page are counted without any.',
  },
];

export default function Ownership() {
  return (
    <section id='features' className='scroll-mt-16'>
      <div className='mx-auto grid grid-cols-1 max-w-[1240px] gap-x-16 gap-y-12 px-4 py-24 sm:px-6 md:py-32 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]'>
        <h2 className='display max-w-[12ch] text-[clamp(2.25rem,1.5rem+2.8vw,3.75rem)]'>It stays your work history</h2>
        <dl className='grid gap-x-12 gap-y-10 sm:grid-cols-2'>
          {POINTS.map((point) => (
            <div key={point.title}>
              <dt className='text-xl font-semibold tracking-[-0.015em]'>{point.title}</dt>
              <dd className='mt-2 max-w-[40ch] leading-relaxed text-fg-muted'>{point.body}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
