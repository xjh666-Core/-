import request from './request'

export const fetchReportOverview = () => request.get('/reports/overview')
