import api from '../../../lib/axios';
import { API_KEYS } from '../../../utils/apiConfig';
import { resolveCountry } from '../../../utils/geo';

export const handleHome = async (lang: any, country: any) => {

    const res = await api.get(`/api/v1/feed/GetHome/${API_KEYS.FEED_AUTH}/web/${resolveCountry(country)}/${lang || 'en'}`);
    return res.data;
};