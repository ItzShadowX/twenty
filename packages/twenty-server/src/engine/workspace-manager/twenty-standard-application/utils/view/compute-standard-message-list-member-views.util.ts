import { msg } from '@lingui/core/macro';
import { ViewType, ViewKey } from 'twenty-shared/types';

import { INDEX_VIEW_NAME } from 'src/engine/metadata-modules/view/constants/index-view-name.constant';
import { type FlatView } from 'src/engine/metadata-modules/flat-view/types/flat-view.type';
import {
  createStandardViewFlatMetadata,
  type CreateStandardViewArgs,
} from 'src/engine/workspace-manager/twenty-standard-application/utils/view/create-standard-view-flat-metadata.util';
import { i18nLabel } from 'src/engine/workspace-manager/twenty-standard-application/utils/i18n-label.util';

export const computeStandardMessageListMemberViews = (
  args: Omit<CreateStandardViewArgs<'messageListMember'>, 'context'>,
): Record<string, FlatView> => {
  return {
    allMessageListMembers: createStandardViewFlatMetadata({
      ...args,
      objectName: 'messageListMember',
      context: {
        viewName: 'allMessageListMembers',
        name: INDEX_VIEW_NAME,
        type: ViewType.TABLE,
        key: ViewKey.INDEX,
        position: 0,
        icon: 'IconTable',
      },
    }),
    // Embedded by the list page members widget, so it must stay a TABLE_WIDGET view without the INDEX key
    listRecordPageMembers: createStandardViewFlatMetadata({
      ...args,
      objectName: 'messageListMember',
      context: {
        viewName: 'listRecordPageMembers',
        name: i18nLabel(
          msg({ message: `List Members Table`, context: 'view.name' }),
        ),
        type: ViewType.TABLE_WIDGET,
        key: null,
        position: 1,
        icon: 'IconTable',
      },
    }),
  };
};
