import { createFileRoute } from '@tanstack/react-router';
import { WelcomeScreen } from '../components/cardo/secondary-screens';
export const Route = createFileRoute('/boas-vindas')({ head: () => ({ meta: [{ title: 'Bem-vindo — Cardo.AI' }, { name: 'description', content: 'Cardo.AI — Sua inteligência. Sem limites. Prévia da Etapa 1.' }, { property: 'og:title', content: 'Bem-vindo — Cardo.AI' }, { property: 'og:description', content: 'Sua inteligência. Sem limites.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] }), component: Page });
function Page() { return <WelcomeScreen />; }
