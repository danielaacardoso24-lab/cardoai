import { createFileRoute } from '@tanstack/react-router';
import { HistoryScreen } from '../components/cardo/secondary-screens';
export const Route = createFileRoute('/historico')({ head: () => ({ meta: [{ title: 'Histórico — Cardo.AI' }, { name: 'description', content: 'Cardo.AI — Sua inteligência. Sem limites. Prévia da Etapa 1.' }, { property: 'og:title', content: 'Histórico — Cardo.AI' }, { property: 'og:description', content: 'Sua inteligência. Sem limites.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] }), component: Page });
function Page() { return <HistoryScreen />; }
