import { getPublicAssetUrl } from 'twenty-sdk/utils';

type FirecrawlMarkProps = {
  size?: number;
};

export const FirecrawlMark = ({ size = 20 }: FirecrawlMarkProps) => (
  <img
    src={getPublicAssetUrl('firecrawl-logo.svg')}
    alt="Firecrawl"
    width={size}
    height={size}
    style={{ display: 'block', flexShrink: 0 }}
  />
);
