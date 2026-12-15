import { createFileRoute } from '@tanstack/react-router';
import { QuizApp } from '~/components/quiz/Quiz';
import { PageShell } from '~/components/site/SiteChrome';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/quiz')({
  head: () =>
    seo({
      title: 'Quiz · Lamina',
      description: 'Identify and locate structures of the heart and brain on a 3D model: ten questions a round, with a review of every mistake.',
      path: '/quiz'
    }),
  component: QuizPage
});

function QuizPage() {
  return (
    <PageShell>
      <QuizApp />
    </PageShell>
  );
}
