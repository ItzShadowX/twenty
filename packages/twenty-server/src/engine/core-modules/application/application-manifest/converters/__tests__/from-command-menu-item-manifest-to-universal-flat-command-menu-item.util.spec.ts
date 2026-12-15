import { fromCommandMenuItemManifestToUniversalFlatCommandMenuItem } from 'src/engine/core-modules/application/application-manifest/converters/from-command-menu-item-manifest-to-universal-flat-command-menu-item.util';

const APPLICATION_UNIVERSAL_IDENTIFIER = '11111111-1111-4111-8111-111111111111';
const COMMAND_UNIVERSAL_IDENTIFIER = '22222222-2222-4222-8222-222222222222';
const FRONT_COMPONENT_UNIVERSAL_IDENTIFIER =
  '33333333-3333-4333-8333-333333333333';
const NOW = '2026-12-15T00:00:00.000Z';

describe('fromCommandMenuItemManifestToUniversalFlatCommandMenuItem', () => {
  it('uses the given position', () => {
    expect(
      fromCommandMenuItemManifestToUniversalFlatCommandMenuItem({
        applicationUniversalIdentifier: APPLICATION_UNIVERSAL_IDENTIFIER,
        position: 2,
        now: NOW,
        commandMenuItemManifest: {
          universalIdentifier: COMMAND_UNIVERSAL_IDENTIFIER,
          label: 'Enrich',
          frontComponentUniversalIdentifier:
            FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
        },
      }),
    ).toMatchObject({
      universalIdentifier: COMMAND_UNIVERSAL_IDENTIFIER,
      position: 2,
      frontComponentUniversalIdentifier: FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
    });
  });
});
