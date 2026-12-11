import { createFileRoute } from '@tanstack/react-router';
import { AccountScreen } from '../components/cardo/secondary-screens';
export const Route = createFileRoute('/recuperar-senha')({ head: () => ({ meta: [{ title: 'Recuperar senha — Cardo.AI' }, { name: 'description', content: 'Cardo.AI — Sua inteligência. Sem limites. Prévia da Etapa 1.' }, { property: 'og:title', content: 'Recuperar senha — Cardo.AI' }, { property: 'og:description', content: 'Sua inteligência. Sem limites.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] }), component: Page });
function Page() { return <AccountScreen kind="recovery"/>; }
