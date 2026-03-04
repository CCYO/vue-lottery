// src/utils/request/index.ts

import {
  setAuthNavigation,
  setNotFoundNavigation,
  setErrorNavigation,
} from "./_api";
import { isApiError } from "./helper";
import Auth from "./auth";
import Test from "./test";

export default {
  Test,
  Auth,
  isApiError,
  setAuthNavigation,
  setNotFoundNavigation,
  setErrorNavigation,
};
