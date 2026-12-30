const COLUMNS: { name: string; cards: { role: string; company: string; resume?: string; due?: string }[] }[] = [
  { name: 'Saved', cards: [{ role: 'Design engineer', company: 'Lumen & Co' }] },
  {
    name: 'Applied',
    cards: [
      { role: 'Frontend engineer', company: 'Harbor Health', resume: 'Frontend', due: 'Follow up today' },
      { role: 'Data engineer', company: 'Tramline', resume: 'Data' },
    ],
  },
  {
    name: 'Interviewing',
    cards: [{ role: 'Engineering manager', company: 'Oakfield', resume: 'Leadership' }],
  },
  { name: 'Offer', cards: [{ role: 'Senior frontend engineer', company: 'Fable Street', resume: 'Frontend' }] },
];

export default function Tracking() {
  return (
    <section className='bg-[var(--night)] text-white'>
      <div className='mx-auto max-w-[1240px] px-4 py-24 sm:px-6 md:py-32'>
        <div className='grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end lg:gap-16'>
          <h2 className='display max-w-[17ch] text-[clamp(2.25rem,1.5rem+2.8vw,3.75rem)]'>
            Know which resume went where
          </h2>
          <p className='max-w-[52ch] text-lg leading-relaxed text-[#b6c1d3]'>
            When they call back three weeks later, you can open exactly what they are looking at. Log each application
            with the resume you sent, set a date to follow up, and move it along as you hear back.
          </p>
        </div>

        <div className='mt-14 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-4'>
          {COLUMNS.map((column) => (
            <div key={column.name}>
              <h3 className='flex items-baseline justify-between border-b border-white/25 pb-2 text-[15px] font-medium'>
                {column.name}
                <span className='text-sm font-normal text-[#b6c1d3]'>{column.cards.length}</span>
              </h3>
              <ul className='mt-4 space-y-3'>
                {column.cards.map((card) => (
                  <li key={card.role} className='paper rounded-[3px] px-4 py-3.5'>
                    <p className='text-[15px] font-semibold leading-snug'>{card.role}</p>
                    <p className='text-sm text-[var(--paper-muted)]'>{card.company}</p>
                    {card.resume && <p className='mt-3 text-sm'>Sent: {card.resume} resume</p>}
                    {card.due && (
                      <p className='mt-1 text-sm font-medium'>
                        <span className='marker' data-on='true'>
                          {card.due}
                        </span>
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
