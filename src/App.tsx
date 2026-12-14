import { SyncIndicator } from './components/CloudAccount';
import { UpdateBanner } from './components/InstallApp';
import { COURSE_LOCATION, COURSE_NAME } from './data/course';
import { HistoryScreen } from './screens/HistoryScreen';
import { HomeScreen } from './screens/HomeScreen';
import { NewRoundScreen } from './screens/NewRoundScreen';
import { PlayScreen } from './screens/PlayScreen';
import { RoundDetailScreen } from './screens/RoundDetailScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { hrefFor, parseHash, useHash, type Route } from './state/router';

function Screen({ route }: { route: Route }) {
  switch (route.name) {
    case 'home':
      return <HomeScreen />;
    case 'new':
      return <NewRoundScreen />;
    case 'play':
      return <PlayScreen roundId={route.roundId} hole={route.hole} />;
    case 'round':
      return <RoundDetailScreen roundId={route.roundId} />;
    case 'history':
      return <HistoryScreen />;
    case 'settings':
      return <SettingsScreen />;
  }
}

const NAV: { route: Route; label: string; icon: string }[] = [
  { route: { name: 'home' }, label: 'Home', icon: '⛳' },
  { route: { name: 'new' }, label: 'New round', icon: '＋' },
  { route: { name: 'history' }, label: 'Rounds', icon: '☰' },
  { route: { name: 'settings' }, label: 'Settings', icon: '⚙' },
];

export default function App() {
  const route = parseHash(useHash());
  const activeTab = route.name === 'round' || route.name === 'play' ? 'history' : route.name;

  return (
    <div className={`app${route.name === 'play' ? ' app--play' : ''}`}>
      <header className="app-header">
        <a href={hrefFor({ name: 'home' })} className="brand">
          <img className="brand-logo" src="./icon.svg" alt="" width="40" height="40" />
          <span className="brand-text">
            <span className="brand-name">Lakewood</span>
            <span className="brand-sub">Golf &amp; Country Club · Round Tracker</span>
          </span>
        </a>
        <SyncIndicator />
      </header>
      <UpdateBanner />
      <main>
        <Screen route={route} />
      </main>
      {route.name !== 'play' && (
      <nav className="tab-bar" aria-label="Main">
        {NAV.map((item) => (
          <a
            key={item.route.name}
            href={hrefFor(item.route)}
            className={activeTab === item.route.name ? 'active' : ''}
            aria-current={activeTab === item.route.name ? 'page' : undefined}
          >
            <span aria-hidden>{item.icon}</span>
            {item.label}
          </a>
        ))}
      </nav>
      )}
      <footer className="sr-only">
        {COURSE_NAME}, {COURSE_LOCATION}
      </footer>
    </div>
  );
}
