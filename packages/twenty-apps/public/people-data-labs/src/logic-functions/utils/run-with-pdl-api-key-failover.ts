import { PDL_API_KEY_COOLDOWN_MS_BY_HTTP_STATUS } from 'src/constants/pdl-api-key-cooldown-ms-by-http-status';
import { getPdlApiKeys } from 'src/logic-functions/utils/get-pdl-api-keys';
import { isDefined } from 'src/utils/is-defined';

type PdlKeyedResponse<TResult> = {
  httpStatus: number;
  result: TResult;
};

const cooldownUntilByApiKey = new Map<string, number>();

export const resetPdlApiKeyCooldowns = (): void => {
  cooldownUntilByApiKey.clear();
};

const isTransientHttpStatus = (httpStatus: number): boolean =>
  httpStatus === 0 || httpStatus >= 500;

const isCoolingDown = (apiKey: string): boolean =>
  (cooldownUntilByApiKey.get(apiKey) ?? 0) > Date.now();

// Not-found results never fail over: every key queries the same PDL dataset.
export const runWithPdlApiKeyFailover = async <TResult>(
  send: (apiKey: string) => Promise<PdlKeyedResponse<TResult>>,
): Promise<TResult> => {
  const apiKeys = getPdlApiKeys();
  const orderedApiKeys = [
    ...apiKeys.filter((apiKey) => !isCoolingDown(apiKey)),
    ...apiKeys.filter(isCoolingDown),
  ];

  const sendFrom = async (index: number): Promise<TResult> => {
    const apiKey = orderedApiKeys[index];
    const { httpStatus, result } = await send(apiKey);
    const cooldownMs = PDL_API_KEY_COOLDOWN_MS_BY_HTTP_STATUS.get(httpStatus);

    if (isDefined(cooldownMs)) {
      cooldownUntilByApiKey.set(apiKey, Date.now() + cooldownMs);
    }

    const isLastApiKey = index === orderedApiKeys.length - 1;
    const shouldTryNextApiKey =
      isDefined(cooldownMs) || isTransientHttpStatus(httpStatus);

    if (isLastApiKey || !shouldTryNextApiKey) {
      return result;
    }

    return sendFrom(index + 1);
  };

  return sendFrom(0);
};
