from django.urls import path, re_path
from rest_framework import routers
from rest_framework_simplejwt.views import (

    TokenObtainPairView,
    TokenRefreshView,
)

from .views import (
    AuthUserDetail, AuthUserPhoto, CompanyView, CompanyDetailView, Login, PasswordResetView,
    PasswordChangeView, LoginWithEmployeeId,
    ChangeLanguageView, PasswordResetConfirmView, ProfileDetail, CreateHierarchyRequest, ChangeStatus, ResendInvite,
    UserSearch, TranslationScript, TranslationData, LanguageList, SessionList, SessionDetail, CompanyUsers,
    DjangoTokenVerify,SessionMemoViewSet,
    UploadCsv, ActivateUsers,
    CompanyBulkDestroyAPIView, ReactivateUsers,
    StatisticsData, RatingsData, HeadCountsData, SampleCsv, DownloadCsv, Contact,
    CompanyHistory, AuthUserCreate, Timezones, IpList,IpDetail,CompanyIpDetail,IPCheck)

urlpatterns = [
    path('token/', TokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('token/validate/', DjangoTokenVerify.as_view(), name='token_validate'),
    path('token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),

    path('auth_user/photos/', AuthUserPhoto.as_view(), name='user_photo'),
    path('auth_user/', AuthUserCreate.as_view(), name='user_create'),
    path('auth_user/<str:uuid>/', AuthUserDetail.as_view(), name='user_retrieve_update_delete'),


    path('company/delete/', CompanyBulkDestroyAPIView.as_view(), name='company_bulk_delete'),
    path('company/<str:uuid>/users/', CompanyUsers.as_view(), name='company_users'),
    path('company/<str:uuid>/', CompanyDetailView.as_view(), name='company_detail'),
    path('company/<str:uuid>/history/', CompanyHistory.as_view(), name='company_history'),
    path('company/', CompanyView.as_view(), name='company_list'),
    path('login/', Login.as_view(), name='login'),
    path('login/<str:uuid>/',LoginWithEmployeeId.as_view(), name='loginWithEmpid'),
    path('profile/', ProfileDetail.as_view(), name='hierarchy_detail'),
    path('request/', CreateHierarchyRequest.as_view(), name='create_hierarchy_request'),
    path('request/<int:pk>/', ChangeStatus.as_view(), name="change_status"),
    path('resend_invite/<int:pk>/', ResendInvite.as_view(), name='resend_invite'),
    path('search/user/', UserSearch.as_view(), name='user_search'),
    path('session/', SessionList.as_view(), name='session_list'),
    path('session/<str:uuid>/', SessionDetail.as_view(), name='session_detail'),

    path('graph/stats/', StatisticsData.as_view(), name='statistics_data'),
    path('graph/stats/<str:uuid>/', StatisticsData.as_view(), name='statistics_data_detail'),
    path('graph/ratings/', RatingsData.as_view(), name='ratings_data'),
    path('graph/counts/', HeadCountsData.as_view(), name='counts_data'),

    # password reset and change
    path('password/change/', PasswordChangeView.as_view(), name='password_change'),
    path('password/reset_request/', PasswordResetView.as_view(), name='password_reset_request'),
    re_path(r'password/reset/', PasswordResetConfirmView.as_view(), name='password_reset'),

    # language api
    path('change_language/', ChangeLanguageView.as_view(), name='change_language'),
    path('language_list/', LanguageList.as_view(), name='language_list'),
    path('jsi18n_script/', TranslationScript.as_view(domain='djangojs'), name='javascript-catalog-script'),
    path('jsi18n_data/', TranslationData.as_view(domain='djangojs'), name='javascript-catalog'),

    path('upload_csv/<str:uuid>/', UploadCsv.as_view(), name='upload_csv'),
    path('sample_csv/sample.csv', SampleCsv.as_view(), name='sample_csv'),
    path('download_csv/<str:uuid>/', DownloadCsv.as_view(), name='download_csv'),
    path('activate_users/', ActivateUsers.as_view(), name='activate_users'),
    path('reactivate_users/', ReactivateUsers.as_view(), name='reactivate_users'),
    path('contact/', Contact.as_view(), name='contact_form'),
    path('timezones/', Timezones.as_view(), name='timezones'),
    path('ip/', IpList.as_view(),name='create_ip'),
    path('ip/<int:pk>/', IpDetail.as_view(),name='ip_detail'),
    path('company/<str:uuid>/ip/', CompanyIpDetail.as_view(), name='company_ip_detail'),
    path('ip_check/', IPCheck.as_view(), name='company_ip_check'),
]

router = routers.SimpleRouter()
router.register(r'session_memo', SessionMemoViewSet, basename='SessionMemo')

urlpatterns = urlpatterns + router.urls