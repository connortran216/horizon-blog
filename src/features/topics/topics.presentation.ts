/**
 * The topic row's data: the topics worth linking to, as the row draws them.
 * Pure on purpose, so the rules (a topic with no blog is not shown, the API's order
 * is kept, the link comes from the slug) are tested without a DOM.
 */

import { isTopicSlug, toPublicTopicPath, type PublicTopic } from '../../core'

export interface TopicLink {
  readonly slug: string
  readonly name: string
  readonly count: number
  readonly href: string
}

/** The topics with at least one blog, in the order the API gave them. */
export function topicsWithPosts(topics: readonly PublicTopic[]): TopicLink[] {
  return topics
    .filter((topic) => topic.postCount >= 1 && isTopicSlug(topic.slug))
    .map((topic) => ({
      slug: topic.slug,
      name: topic.name,
      count: topic.postCount,
      href: toPublicTopicPath(topic.slug),
    }))
}
