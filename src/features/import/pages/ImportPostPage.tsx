/**
 * The import page: bring in an article that was published elsewhere, as a draft.
 *
 * Composed from `ContentContainer`, `Section`, `Stack`, `Eyebrow`, `Heading`, `Text` and
 * `ImportForm`. Nothing is published: a successful import lands the writer in the editor on the new
 * draft (see `useImportPost`). Page chrome is the editor's, so the two read as one studio.
 */

import { ContentContainer, Eyebrow, Heading, Section, Stack, Text } from '../../../design-system'
import { ImportForm } from '../components/ImportForm'
import { useImportPost } from '../useImportPost'

export type ImportPostViewProps = Parameters<typeof ImportForm>[0]

/** The page without its hook, so every state can be rendered as markup. */
export const ImportPostView = ({ model }: ImportPostViewProps) => (
  <ContentContainer>
    <Section density="compact">
      <Stack gap={8}>
        <Stack as="header" gap={3}>
          <Eyebrow as="p">Writing studio</Eyebrow>
          <Heading as="h1" recipe="pageTitle">
            Import a post
          </Heading>
          <Text recipe="body">
            Bring in an article you already published. It arrives as a draft you can edit before
            anything goes live.
          </Text>
        </Stack>
        <ImportForm model={model} />
      </Stack>
    </Section>
  </ContentContainer>
)

const ImportPostPage = () => <ImportPostView model={useImportPost()} />

export default ImportPostPage
