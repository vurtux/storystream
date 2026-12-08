import api from '../../../lib/axios';
import { API_KEYS } from '../../../utils/apiConfig';
import { resolveCountry } from '../../../utils/geo';

export const handleDefaultSearchApi = async (country: any) => {

    const res = await api.get(`/api/v1/feed/GetSearchSuggestions/${API_KEYS.FEED_AUTH}/web/${resolveCountry(country)}/en`);
    return res.data;
};

export const handleSearchApi = async (searchKey: any, country: any) => {

    const res = await api.get(`/api/v1/feed/GetSearchResults/${API_KEYS.FEED_AUTH}/web/${resolveCountry(country)}/pl/${encodeURIComponent(searchKey)}`);
    return res.data;
};