import { Box, Flex } from '@chakra-ui/react'
import type { IconType } from 'react-icons'
import { FiBarChart2, FiCpu, FiFeather } from 'react-icons/fi'

import { useAuth } from '../../../context/AuthContext'
import { can } from '../../../core/authorization/authorization'
import {
  ActionLink,
  ContentContainer,
  Divider,
  Eyebrow,
  Heading,
  Reveal,
  Section,
  SignalLine,
  SignalRoute,
  SignalTarget,
  Stack,
  Text,
  Typeset,
} from '../../../design-system'
import { space } from '../../../theme/tokens'
import { WRITE_COPY } from '../write.copy'

const SECTION_ICONS: Record<string, IconType> = {
  'write-editor': FiFeather,
  'write-analytics': FiBarChart2,
  'write-agent': FiCpu,
}

/** After sign-up or sign-in from here, the writer lands in the editor. */
const RETURN_STATE = { from: '/blog-editor' } as const

const WritePage = () => {
  const { user } = useAuth()
  const canWrite = can(user?.authorization, 'content:manage:own')

  return (
    <ContentContainer>
      <Section density="comfortable" aria-labelledby="write-title">
        <Stack gap={8}>
          <Stack gap={6}>
            <Eyebrow as="p">{WRITE_COPY.eyebrow}</Eyebrow>
            <Heading recipe="display" as="h1" id="write-title" maxW="9em">
              <Typeset emphasis={WRITE_COPY.emphasis}>{WRITE_COPY.headline}</Typeset>
            </Heading>
          </Stack>

          <Text recipe="prose" color="text.secondary" maxW="prose">
            {WRITE_COPY.lede}
          </Text>

          <Flex gap={space[6]} alignItems="center" flexWrap="wrap">
            {user ? (
              canWrite ? (
                <ActionLink to="/blog-editor" weight="primary">
                  {WRITE_COPY.actions.start}
                </ActionLink>
              ) : null
            ) : (
              <>
                <ActionLink to="/register" state={RETURN_STATE} weight="primary">
                  {WRITE_COPY.actions.signUp}
                </ActionLink>
                <ActionLink to="/login" state={RETURN_STATE}>
                  {WRITE_COPY.actions.signIn}
                </ActionLink>
              </>
            )}
          </Flex>
        </Stack>
      </Section>

      <Section density="compact" aria-label="Why write on Horizon">
        <SignalRoute pace="position">
          <SignalLine tone="action" mb={6} />
          <Stack gap={12}>
            {WRITE_COPY.sections.map((section) => (
              <Reveal key={section.id}>
                <Stack as="section" gap={3} aria-labelledby={section.id}>
                  <Flex alignItems="center" gap={space[4]} minW={0}>
                    <Box
                      as={SECTION_ICONS[section.id]}
                      boxSize={space[6]}
                      color="action.primary"
                      flexShrink={0}
                      aria-hidden="true"
                    />
                    <SignalTarget>
                      <Heading recipe="sectionTitle" as="h2" id={section.id} minW={0}>
                        {section.heading}
                      </Heading>
                    </SignalTarget>
                  </Flex>
                  <Text recipe="body" maxW="prose">
                    {section.body}
                  </Text>
                </Stack>
              </Reveal>
            ))}
          </Stack>
        </SignalRoute>
      </Section>

      <Section density="compact">
        <Stack gap={4}>
          <Divider />
          <Text recipe="metadata" maxW="prose">
            {WRITE_COPY.aiTraining}
          </Text>
        </Stack>
      </Section>
    </ContentContainer>
  )
}

export default WritePage
