/**
 * Shapes returned by https://automationexercise.com/api_list.
 *
 * One rule drives every type here: the API answers HTTP 200 even when the call
 * failed. The real outcome is `responseCode` inside the JSON body, so both are
 * modelled and both get asserted (see ApiClient).
 */

/** Every endpoint returns at least a response code, and usually a message. */
export interface ApiEnvelope {
  responseCode: number;
  message?: string;
}

export interface ProductCategory {
  usertype: { usertype: string };
  category: string;
}

export interface Product {
  id: number;
  name: string;
  price: string;
  brand: string;
  category: ProductCategory;
}

export interface ProductsListResponse extends ApiEnvelope {
  products: Product[];
}

export interface BrandsListResponse extends ApiEnvelope {
  brands: Array<{ id: number; brand: string }>;
}

export interface UserDetail {
  id: number;
  name: string;
  email: string;
  title: string;
  birth_day: string;
  birth_month: string;
  birth_year: string;
  first_name: string;
  last_name: string;
  company: string;
  address1: string;
  address2: string;
  country: string;
  state: string;
  city: string;
  zipcode: string;
}

export interface UserDetailResponse extends ApiEnvelope {
  user: UserDetail;
}

/**
 * The createAccount contract. Field names follow the API (firstname, zipcode...),
 * not the UI labels, because this payload is what the endpoint accepts.
 */
export interface AccountPayload {
  name: string;
  email: string;
  password: string;
  title: string;
  birth_date: string;
  birth_month: string;
  birth_year: string;
  firstname: string;
  lastname: string;
  company: string;
  address1: string;
  address2: string;
  country: string;
  zipcode: string;
  state: string;
  city: string;
  mobile_number: string;
}

export interface ApiResult<T> {
  /** HTTP status line, kept because the docs quote it (200/201/405...). */
  httpStatus: number;
  /** Parsed body, which carries the real responseCode. */
  body: T;
}

/** Documented messages, kept in one place so specs do not hardcode prose twice. */
export const API_MESSAGES = {
  userCreated: 'User created!',
  emailAlreadyExists: 'Email already exists!',
  accountDeleted: 'Account deleted!',
  userUpdated: 'User updated!',
  accountNotFound: 'Account not found!',
  userExists: 'User exists!',
  userNotFound: 'User not found!',
  methodNotSupported: 'This request method is not supported.',
  searchParameterMissing: 'Bad request, search_product parameter is missing in POST request.',
  loginParameterMissing: 'Bad request, email or password parameter is missing in POST request.',
  emailParameterMissing: 'Bad request, email parameter is missing in GET request.',
} as const;
