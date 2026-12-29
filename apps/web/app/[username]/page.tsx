import { cache } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import type { Profile, VersionBlockDetail } from '@monolenz/types/entities';
import { createServerApiClient } from '@/lib/api/server';
import { createProfileApi } from '@/lib/api/profile';
import { OG_IMAGE, SITE_URL } from '@/lib/site';
import { getTheme } from '@/lib/themes';
import { MadeWithBadge } from '@/app/components/MadeWithBadge';
import { VisitBeacon } from '@/app/components/VisitBeacon';
import { ProfileToolbar } from './ProfileToolbar';
import { ProfileHeader, ProfileSections, profileDisplayName } from '@/app/components/profile/ProfileDocument';

// generateMetadata and the page both need the profile; cache() makes it one
// API call (and one DB client) per request instead of two.
const loadPublicProfile = cache(async (username: string) => {
  const client = await createServerApiClient();
  return createProfileApi(client).getPublicProfile(username);
});

// ============================================================================
// Metadata
// ============================================================================

interface PageProps {
  params: Promise<{ username: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { username } = await params;
  const profile = await loadPublicProfile(username);

  if (!profile) {
    return { title: 'Profile Not Found | Monolenz' };
  }

  const name = profileDisplayName(profile);
  const title = `${name} | Monolenz`;
  const description = profile.bio ?? `${name}'s professional profile on Monolenz`;
  const url = `${SITE_URL}/${profile.username}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: 'profile',
      images: [OG_IMAGE],
    },
    twitter: {
      card: 'summary',
      title,
      description,
    },
  };
}

// ============================================================================
// Page
// ============================================================================

export default async function PublicProfilePage({ params }: PageProps) {
  const { username } = await params;
  const client = await createServerApiClient();
  const profileApi = createProfileApi(client);

  const [profile, latestVersion] = await Promise.all([
    loadPublicProfile(username),
    profileApi.getLatestVersion(username),
  ]);

  if (!profile) {
    notFound();
  }

  const blocks = (latestVersion?.blocks ?? []).filter((b) => b.is_visible !== false);

  return <PublicProfileView profile={profile} blocks={blocks} />;
}

// ============================================================================
// Public Profile View
// ============================================================================

function PublicProfileView({ profile, blocks }: { profile: Profile; blocks: VersionBlockDetail[] }) {
  const theme = getTheme(profile.theme);
  return (
    <div
      className='min-h-screen bg-background text-foreground print:bg-white'
      style={theme.cssVars as React.CSSProperties}
    >
      <VisitBeacon target={{ username: profile.username }} />
      <ProfileToolbar username={profile.username} />

      <main className='mx-auto max-w-3xl px-5 sm:px-8 pt-10 sm:pt-16 pb-20 print:p-0 print:max-w-none'>
        <ProfileHeader profile={profile} />
        <div className='mt-14 print:mt-8'>
          <ProfileSections blocks={blocks} emptyMessage={'This profile doesn\u2019t have any public entries yet.'} />
        </div>
      </main>

      <footer className='print:hidden border-t'>
        <div className='mx-auto max-w-3xl px-5 sm:px-8 py-6 flex items-center justify-between text-xs text-muted-foreground'>
          <span>/{profile.username}</span>
          {profile.show_badge !== false && <MadeWithBadge />}
        </div>
      </footer>
    </div>
  );
}
