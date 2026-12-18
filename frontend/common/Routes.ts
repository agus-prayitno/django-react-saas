import { config } from "_common/config";

const root = config.ADMIN_ROOT;

export const ROUTES = {
  ACTIVATE_USERS: `${root}/api/v1/activate_users/`,

  AUTH: {
    CHANGE: `${root}/api/v1/password/change/`,
    RESET: `${root}/api/v1/password/reset/`,
    RESET_REQUEST: `${root}/api/v1/password/reset_request/`,
  },
  COMMENT: `${root}/api/v1/comment/`,
  COMMENTS: `${root}/api/v1/comments/`,
  COMPANY: (uuid?: number | string) =>
    uuid ? `${root}/api/v1/company/${uuid}/` : `${root}/api/v1/company/`,
  COMPANY_DELETE: `${root}/api/v1/company/delete/`,
  COMPANY_HISTORY: (uuid: string | number) =>
    `${root}/api/v1/company/${uuid}/history/`,
  COMPANY_USERS: (uuid: string | number) =>
    `${root}/api/v1/company/${uuid}/users/`,
  CSV_UPLOAD: `${root}/api/v1/upload_csv/`,
  DOWNLOAD_CSV: (uuid: string | number) =>
    `${root}/api/v1/download_csv/${uuid}/`,
  GRAPH: {
    COUNTS: `${root}/api/v1/graph/counts/`,
    RATINGS: `${root}/api/v1/graph/ratings/`,
    STATS: (uuid?: string): string =>
      uuid
        ? `${root}/api/v1/graph/stats/${uuid}/`
        : `${root}/api/v1/graph/stats/`,
  },
  IP_CHECK: `${root}/api/v1/ip_check/`,
  LANGUAGE: {
    CHANGE_LANGUAGE: `${root}/api/v1/change_language/`,
    GET_LANGUAGE_CATALOG: `${root}/api/v1/jsi18n_data/`,
    GET_LIST_OF_LANGUAGES: `${root}/api/v1/language_list/`,
  },
  LOGIN: `${root}/api/v1/login/`,
  LOGIN_COMPANY: (uuid: string) => `${root}/api/v1/login/${uuid}/`,
  PHOTO: `${root}/api/v1/auth_user/photos/`,
  PROFILE: `${root}/api/v1/profile/`,
  REACTIVATE_USERS: `${root}/api/v1/reactivate_users/`,
  REQUEST: `${root}/api/v1/request/`,
  RESEND_INVITE: `${root}/api/v1/resend_invite/`,
  SAMPLE_CSV: `${root}/api/v1/sample_csv/sample.csv`,
  SEND_CONTACT: `${root}/api/v1/contact/`,

  SEARCH_USER: (page?: number) =>
    page
      ? `${root}/api/v1/search/user/?page_number=${page}`
      : `${root}/api/v1/search/user/`,
  SESSION: (uuid?: string) =>
    uuid ? `${root}/api/v1/session/${uuid}/` : `${root}/api/v1/session/`,
  SESSION_MEMO: (uuid?: string) =>
    uuid
      ? `${root}/api/v1/session_memo/${uuid}/`
      : `${root}/api/v1/session_memo/`,
  SUGGESTIONS: `${root}/api/v1/suggestions/`,
  TOKEN_REFRESH: `${root}/api/v1/token/refresh/`,
  TOKEN_VALIDATE: `${root}/api/v1/token/validate/`,
  USER: (uuid?: number | string) =>
    uuid ? `${root}/api/v1/auth_user/${uuid}/` : `${root}/api/v1/auth_user/`,
};
