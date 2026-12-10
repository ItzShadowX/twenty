import { beforeEach, describe, expect, it, vi } from 'vitest';

const { updateTrackedPageMock, createTrackedPageMock, listPagesMock } =
  vi.hoisted(() => ({
    updateTrackedPageMock: vi.fn(),
    createTrackedPageMock: vi.fn(),
    listPagesMock: vi.fn(),
  }));

vi.mock('twenty-sdk/logic-function', () => ({
  ai: { generate: vi.fn() },
  kv: { get: vi.fn(), set: vi.fn(), delete: vi.fn() },
  enqueueJobs: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('src/utils/crm-client', () => ({
  getCompanyById: vi.fn().mockResolvedValue({
    id: 'company-1',
    name: 'Acme',
    domainName: { primaryLinkUrl: 'https://acme.com' },
  }),
  listTrackedPagesByCompany: listPagesMock,
  updateTrackedPage: updateTrackedPageMock,
  createTrackedPage: createTrackedPageMock,
}));

import { watchCompany } from 'src/monitoring/watch-company';

const pausedPage = {
  id: 'page-1',
  url: 'https://acme.com/pricing',
  pageType: 'PRICING',
  isActive: false,
};

describe('watchCompany', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listPagesMock.mockResolvedValue([pausedPage]);
  });

  it('leaves paused pages alone on automatic runs', async () => {
    const result = await watchCompany(
      { companyId: 'company-1', watch: true },
      {
        keyPages: [{ type: 'PRICING', url: 'https://acme.com/pricing' }],
        isAutomatic: true,
      },
    );

    expect(result.success).toBe(true);
    expect(updateTrackedPageMock).not.toHaveBeenCalled();
    expect(createTrackedPageMock).not.toHaveBeenCalled();
  });

  it('reactivates paused pages when a user asks to watch', async () => {
    await watchCompany(
      { companyId: 'company-1', watch: true },
      { keyPages: [{ type: 'PRICING', url: 'https://acme.com/pricing' }] },
    );

    expect(updateTrackedPageMock).toHaveBeenCalledWith('page-1', {
      isActive: true,
    });
  });
});
