import { config } from '~/config/lamina.config';

/** The "Powered by Layerwise" badge: light artwork on the light theme, dark artwork on the dark theme. */
export function PoweredBy({ className }: { className?: string }) {
  return (
    <a href='https://layerwise.app' target='_blank' rel='noopener' className={className ?? 'inline-block shrink-0'}>
      <img src={config.assets.badgeLight} width={174} height={28} loading='lazy' alt='Powered by Layerwise' className='block h-7 w-[174px] dark:hidden' />
      <img src={config.assets.badgeDark} width={174} height={28} loading='lazy' alt='Powered by Layerwise' className='hidden h-7 w-[174px] dark:block' />
    </a>
  );
}
