import { useParams } from 'react-router';
import { EntryFormCard } from '../components/EntryFormCard';
import { MyEntriesCard } from '../components/MyEntriesCard';

/**
 * SCR-VEHICLE-LOG (docs/09 section 5): the Vehicle In-charge's only screen, at /b/:slug (D-109, D-110).
 * It calls EP-VEH-01 to EP-VEH-03 and nothing else: no settings, no search, no alerts.
 */
export function VehicleLogPage() {
  const { slug = '' } = useParams<{ slug: string }>();

  return (
    <div className="space-y-5">
      <h1 className="font-display text-[28px] font-bold uppercase leading-[1.1] tracking-[0.02em] text-text md:text-[32px]">
        Vehicle log
      </h1>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-5">
          <EntryFormCard slug={slug} />
        </div>
        <div className="min-w-0 lg:col-span-7">
          <MyEntriesCard slug={slug} />
        </div>
      </div>
    </div>
  );
}
