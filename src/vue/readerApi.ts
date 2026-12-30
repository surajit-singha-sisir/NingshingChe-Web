import { supabaseBrowser } from './supabase';

const DEVICE_KEY = 'nc.reader.device.v1';
let cachedDeviceId: string | null | undefined;

/**
 * A stable, non-identifying browser key for the same guest actions Android
 * supports. Authenticated calls still resolve their identity from Supabase's
 * user JWT; this value only disambiguates anonymous views and reactions.
 */
function deviceId(): string | null {
  if (import.meta.env.SSR || typeof window === 'undefined') return null;
  if (cachedDeviceId !== undefined) return cachedDeviceId;
  try {
    const existing = localStorage.getItem(DEVICE_KEY);
    if (existing && existing.length >= 8) {
      cachedDeviceId = existing;
      return existing;
    }
    const value = window.crypto?.randomUUID?.()
      || `web-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(DEVICE_KEY, value);
    cachedDeviceId = value;
    return value;
  } catch {
    // Keep the in-memory key when storage is unavailable (private mode).
    cachedDeviceId = `web-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    return cachedDeviceId;
  }
}

/** Browser Supabase calls use the reader's own JWT. No service key enters this module. */
function client() {
  const value = supabaseBrowser();
  if (!value) throw new Error('Reader features are available in the browser.');
  return value;
}

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await client().rpc(name, args);
  if (error) throw error;
  return data as T;
}

export interface ForumCategoryRpc { id?: string; slug?: string; title?: string; description?: string; discussions?: number; replies?: number; is_locked?: boolean }
export interface ForumDiscussionRpc {
  id?: string; category_slug?: string; category_title?: string; title?: string; excerpt?: string; body?: string;
  author_id?: string; author_name?: string; author_avatar_url?: string; views_count?: number; replies_count?: number;
  created_at?: string; last_reply_at?: string; cover_image_url?: string; is_official?: boolean;
  status?: 'Draft' | 'Publish' | 'Unpublish' | string;
}
export interface ForumReplyRpc {
  id?: string; discussion_id?: string; parent_id?: string; author_id?: string; author_name?: string;
  author_avatar_url?: string; body?: string; created_at?: string; like_count?: number; dislike_count?: number;
  agree_count?: number; my_reaction?: string; is_official?: boolean; is_mine?: boolean; is_deleted?: boolean;
}
export interface ForumOverviewRpc {
  order?: string; official_count?: number; categories?: ForumCategoryRpc[]; latest?: ForumDiscussionRpc[];
  total_discussions?: number; total_replies?: number;
}
export interface ForumThreadRpc { discussion?: ForumDiscussionRpc | null; replies?: ForumReplyRpc[] }
export interface ContributorRpc {
  user_id: string; name?: string; avatar_url?: string; articles?: number; songs?: number; comments?: number;
  views?: number; seconds?: number; points?: number;
}
export interface PublicProfileRpc {
  id: string; name?: string; avatar_url?: string; designation?: string; address?: string; joined_at?: string;
  points?: number; month_points?: number; article_views?: number; music_views?: number; forum_views?: number;
  total_views?: number; visitors?: number; minutes_listened?: number; articles?: unknown[]; songs?: unknown[];
}
export interface ProfileItemsRpc { kind?: string; total?: number; items?: Record<string, unknown>[]; totals?: Record<string, number> }
export interface NotificationRpc { id: string; kind?: string; title?: string; body?: string; related_id?: string; is_read?: boolean; created_at?: string }
export interface SubmissionRpc { id: string; content_title?: string; title?: string; status?: string; created_at?: string; updated_at?: string }
export interface ArticleCommentRpc {
  id: string; name?: string; content?: string; status?: string; created_at?: string;
  avatar_url?: string; address?: string; user_id?: string;
}

export const readerApi = {
  forumOverview: (limit = 20, order = 'recent') => rpc<ForumOverviewRpc | null>('forum_overview', { p_limit: limit, p_order: order }),
  forumCategory: (slug: string, limit = 30, offset = 0) => rpc<{ category?: ForumCategoryRpc | null; discussions?: ForumDiscussionRpc[]; total?: number } | null>('forum_category', { p_slug: slug, p_limit: limit, p_offset: offset }),
  forumSearch: (query: string, limit = 30) => rpc<{ query?: string; discussions?: ForumDiscussionRpc[]; total?: number } | null>('forum_search', { p_query: query, p_limit: limit }),
  forumDiscussion: (id: string, countView = false) => rpc<ForumThreadRpc | null>('forum_discussion', { p_id: id, p_count_view: countView, p_device_id: deviceId() }),
  createDiscussion: (categorySlug: string, title: string, body: string) => rpc<ForumThreadRpc | null>('forum_create_discussion', {
    p_category_slug: categorySlug, p_title: title, p_body: body, p_cover_image_url: '', p_cover_delete_url: '',
  }),
  reply: (id: string, body: string, parentId?: string) => rpc<ForumReplyRpc | null>('forum_reply', {
    p_id: id, p_body: body, p_parent_id: parentId || null, p_device_id: deviceId(),
  }),
  editReply: (id: string, body: string) => rpc<ForumReplyRpc | null>('forum_edit_reply', { p_id: id, p_body: body }),
  deleteReply: (id: string) => rpc<{ id?: string } | null>('forum_delete_reply', { p_id: id }),
  react: (replyId: string, kind: 'like' | 'dislike' | 'agree') => rpc<{ reply_id?: string; likes?: number; dislikes?: number; agrees?: number; mine?: string } | null>('forum_react', {
    p_reply_id: replyId, p_kind: kind, p_device_id: deviceId(),
  }),
  forumActivity: (userId: string, limit = 20) => rpc<unknown>('forum_activity', { p_user_id: userId, p_limit: limit }),
  publicProfile: (userId: string) => rpc<PublicProfileRpc | null>('public_profile', { p_user_id: userId }),
  profileItems: (userId: string, kind: string, limit = 5, offset = 0) => rpc<ProfileItemsRpc | null>('profile_items', { p_user_id: userId, p_kind: kind, p_limit: limit, p_offset: offset }),
  contributors: (limit = 50, month?: string) => rpc<{ month_key?: string; contributors?: ContributorRpc[] } | null>('contributor_leaderboard', { p_limit: limit, p_month: month || null }),
  contributorPoints: (userId: string) => rpc<unknown>('contributor_points', { p_user_id: userId }),
  toggleMusicLove: (trackId: string, loved: boolean) => rpc<number>('toggle_music_love', { p_track_id: trackId, p_device_id: deviceId(), p_loved: loved }),
  recordView: (type: 'blog' | 'music' | 'forum', id: string, seconds = 0) => rpc<number | null>('content_view_record', {
    p_type: type, p_id: id, p_device_id: deviceId(), p_seconds: seconds,
  }),
  notifications: async (userId: string) => {
    const { data, error } = await client().from('user_notifications').select('id,kind,title,body,related_id,is_read,created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(30);
    if (error) throw error;
    return data as NotificationRpc[];
  },
  markNotificationsRead: async (userId: string) => {
    const { error } = await client().from('user_notifications').update({ is_read: true }).eq('user_id', userId).eq('is_read', false);
    if (error) throw error;
  },
  submissions: async (userId: string) => {
    const { data, error } = await client().from('submitted_blogs').select('id,content_title,title,status,created_at,updated_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(30);
    if (error) throw error;
    return data as SubmissionRpc[];
  },
  lovedTracks: async (userId: string) => {
    const { data, error } = await client().from('music_loves').select('track_id').eq('user_id', userId);
    if (error) throw error;
    return (data as { track_id: string }[]).map((row) => row.track_id);
  },
  comments: async (blogId: string): Promise<ArticleCommentRpc[]> => {
    const { data, error } = await client().from('comments')
      .select('id,name,content,status,created_at,avatar_url,address,user_id')
      .eq('blog_id', blogId).in('status', ['Publish', 'Deleted'])
      .order('created_at', { ascending: true }).limit(200);
    if (error) throw error;
    return data as ArticleCommentRpc[];
  },
  submitComment: async (input: { blogId: string; blogTitle: string; name: string; email: string; content: string; avatarUrl: string; userId: string }) => {
    const { error } = await client().from('comments').insert({
      blog_id: input.blogId, blog_title: input.blogTitle, name: input.name, address: '', email: input.email,
      phone: '', content: input.content, status: 'Publish', avatar_url: input.avatarUrl, user_id: input.userId,
    });
    if (error) throw error;
  },
  deleteComment: (id: string) => rpc<{ id?: string } | null>('delete_my_article_comment', { p_id: id }),
};
