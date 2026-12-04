/**
 * 클라이언트/서버 공용 도서관 도메인 타입.
 * 도서관 정보나루 Open API 응답을 프록시에서 정규화한 형태를 그대로 기술한다.
 */
export interface LibraryInfo {
  libCode: string;
  libName: string;
  address: string;
  tel: string;
  fax: string;
  homepage: string;
  closed: string;
  operatingTime: string;
  bookCount?: number;
}

export interface BookRecord {
  isbn13: string;
  bookname: string;
  authors: string;
  publisher: string;
  publicationYear: string;
  classNo: string;
  className: string;
  kdcMainClass: string;
  callNumber?: string;
  bookImageURL?: string;
}

export interface RegionInfo {
  code: string;
  name: string;
}

export interface DistrictInfo {
  code: string;
  name: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
  };
}

export interface LibsResult {
  numFound: number;
  /** spec §6.3 계약 필드(정보나루 resultNum). 클라이언트 호환을 위해 numFound와 함께 제공한다. */
  resultNum: number;
  libs: LibraryInfo[];
}

export interface ItemsResult {
  libCode: string;
  libName: string;
  numFound: number;
  books: BookRecord[];
  source: "holdings" | "popular-fallback";
}
