multiversx_sc::imports!();
multiversx_sc::derive_imports!();

pub type AddLiquidityResultType<M> =
    MultiValue3<EsdtTokenPayment<M>, EsdtTokenPayment<M>, EsdtTokenPayment<M>>;

pub mod xexchange_router_proxy {
    multiversx_sc::imports!();
    #[multiversx_sc::proxy]
    pub trait XExchangeRouterProxy {
        #[endpoint(createPair)]
        fn create_pair_endpoint(
            &self,
            first_token_id: TokenIdentifier,
            second_token_id: TokenIdentifier,
            initial_liquidity_adder: ManagedAddress,
            opt_fee_percents: OptionalValue<MultiValue2<u64, u64>>,
            admins: MultiValueEncoded<ManagedAddress>,
        ) -> ManagedAddress;

        #[payable("EGLD")]
        #[endpoint(issueLpToken)]
        fn issue_lp_token(
            &self,
            pair_address: ManagedAddress,
            lp_token_display_name: ManagedBuffer,
            lp_token_ticker: ManagedBuffer,
        );

        #[endpoint(setLocalRoles)]
        fn set_local_roles(&self, pair_address: ManagedAddress);

        #[payable("*")]
        #[endpoint(setSwapEnabledByUser)]
        fn set_swap_enabled_by_user(&self, pair_address: ManagedAddress);
    }
}

pub mod xexchange_simple_lock_proxy {
    multiversx_sc::imports!();
    #[multiversx_sc::proxy]
    pub trait XExchangeSimpleLockProxy {
        #[payable("*")]
        #[endpoint(lockTokens)]
        fn lock_tokens_endpoint(
            &self,
            unlock_epoch: u64,
            opt_destination: OptionalValue<ManagedAddress>,
        ) -> EgldOrEsdtTokenPayment<Self::Api>;
    }
}

pub mod wrap_proxy {
    multiversx_sc::imports!();
    #[multiversx_sc::proxy]
    pub trait WrapProxy {
        #[payable("EGLD")]
        #[endpoint(wrapEgld)]
        fn wrap_egld(&self);

        #[payable("*")]
        #[endpoint(unwrapEgld)]
        fn unwrap_egld(&self);
    }
}

pub mod xexchange_pair_proxy {
    use super::AddLiquidityResultType;

    multiversx_sc::imports!();

    #[multiversx_sc::proxy]
    pub trait XExchangePairProxy {
        #[payable("*")]
        #[endpoint(addInitialLiquidity)]
        fn add_initial_liquidity(&self) -> AddLiquidityResultType<Self::Api>;

        #[view(getLpTokenIdentifier)]
        fn get_lp_token_identifier(&self) -> TokenIdentifier;

        #[payable("*")]
        #[endpoint(swapTokensFixedInput)]
        fn swap_tokens_fixed_input(
            &self,
            token_out: TokenIdentifier,
            amount_out_min: BigUint,
        ) -> EsdtTokenPayment;
    }
}

#[multiversx_sc::module]
pub trait ProxyModule {
    fn create_pair_proxy(
        &self,
        first_token_id: TokenIdentifier,
        second_token_id: TokenIdentifier,
    ) -> ManagedAddress {
        let xexchange_router_address = self.xexchange_router_address().get();
        let initial_liq_adder = self.blockchain().get_sc_address();
        let admins = MultiValueEncoded::<Self::Api, ManagedAddress>::new();

        self.xexchange_router_proxy(xexchange_router_address)
            .create_pair_endpoint(
                first_token_id,
                second_token_id,
                initial_liq_adder,
                OptionalValue::None::<MultiValue2<u64, u64>>,
                admins,
            )
            .execute_on_dest_context()
    }

    fn issue_lp_token_proxy(
        &self,
        pair_address: ManagedAddress,
        lp_token_display_name: ManagedBuffer,
        lp_token_ticker: ManagedBuffer,
        egld_value: BigUint,
    ) {
        let xexchange_router_address = self.xexchange_router_address().get();
        self.xexchange_router_proxy(xexchange_router_address)
            .issue_lp_token(pair_address, lp_token_display_name, lp_token_ticker)
            .with_egld_transfer(egld_value)
            .with_gas_limit((self.blockchain().get_gas_left() / 10) * 9)
            .execute_on_dest_context()
    }

    fn set_local_roles_lp_token_proxy(&self, pair_address: ManagedAddress) {
        let xexchange_router_address = self.xexchange_router_address().get();
        self.xexchange_router_proxy(xexchange_router_address)
            .set_local_roles(pair_address)
            .with_gas_limit((self.blockchain().get_gas_left() / 10) * 9)
            .execute_on_dest_context()
    }

    fn add_initial_liquidity_proxy(
        &self,
        pair_address: ManagedAddress,
        first_token_id: TokenIdentifier,
        first_token_amount: BigUint,
        wrapped_egld_payment: EsdtTokenPayment,
    ) -> EsdtTokenPayment {
        let mut payments = ManagedVec::new();
        payments.push(EsdtTokenPayment::new(first_token_id, 0, first_token_amount));
        payments.push(wrapped_egld_payment);

        let result: AddLiquidityResultType<Self::Api> = self
            .xexchange_pair_proxy(pair_address)
            .add_initial_liquidity()
            .with_multi_token_transfer(payments)
            .execute_on_dest_context();

        let (lp_tokens_received, _, _) = result.into_tuple();

        lp_tokens_received
    }

    fn lock_tokens_proxy(
        &self,
        unlock_epoch: u64,
        payment: EsdtTokenPayment,
    ) -> EgldOrEsdtTokenPayment<Self::Api> {
        let xexchange_simple_lock_address = self.xexchange_simple_lock_address().get();
        self.xexchange_simple_lock_proxy(xexchange_simple_lock_address)
            .lock_tokens_endpoint(unlock_epoch, OptionalValue::None::<ManagedAddress>)
            .with_esdt_transfer(payment)
            .execute_on_dest_context()
    }

    fn set_swap_enabled_by_user_proxy(
        &self,
        pair_address: ManagedAddress,
        payment: EgldOrEsdtTokenPayment<Self::Api>,
    ) {
        let xexchange_router_address = self.xexchange_router_address().get();
        self.xexchange_router_proxy(xexchange_router_address)
            .set_swap_enabled_by_user(pair_address)
            .with_egld_or_single_esdt_transfer(payment)
            .execute_on_dest_context()
    }

    fn get_lp_token_identifier_proxy(&self, pair_address: ManagedAddress) -> TokenIdentifier {
        self.xexchange_pair_proxy(pair_address)
            .get_lp_token_identifier()
            .execute_on_dest_context()
    }

    fn wrap_egld_proxy(&self, amount: BigUint) {
        let wrap_contract_address = self.wrap_contract_address().get();
        self.wrap_proxy(wrap_contract_address)
            .wrap_egld()
            .with_egld_transfer(amount)
            .execute_on_dest_context::<()>()
    }

    fn unwrap_egld_proxy(&self, amount: BigUint) {
        let wrap_contract_address = self.wrap_contract_address().get();
        let wegld_token_id = self.wegld_token_id().get();
        self.wrap_proxy(wrap_contract_address)
            .unwrap_egld()
            .with_esdt_transfer(EsdtTokenPayment::new(wegld_token_id, 0, amount))
            .execute_on_dest_context::<()>();
    }

    fn swap_tokens_fixed_input_proxy(
        &self,
        pair_address: ManagedAddress,
        token_in: TokenIdentifier,
        amount_in: BigUint,
        token_out: TokenIdentifier,
        amount_out_min: BigUint,
    ) -> EsdtTokenPayment {
        let payment = EsdtTokenPayment::new(token_in, 0, amount_in);

        self.xexchange_pair_proxy(pair_address)
            .swap_tokens_fixed_input(token_out, amount_out_min)
            .with_esdt_transfer(payment)
            .execute_on_dest_context()
    }

    #[proxy]
    fn xexchange_router_proxy(
        &self,
        to: ManagedAddress,
    ) -> xexchange_router_proxy::Proxy<Self::Api>;

    #[proxy]
    fn xexchange_simple_lock_proxy(
        &self,
        to: ManagedAddress,
    ) -> xexchange_simple_lock_proxy::Proxy<Self::Api>;

    #[proxy]
    fn wrap_proxy(&self, to: ManagedAddress) -> wrap_proxy::Proxy<Self::Api>;

    #[proxy]
    fn xexchange_pair_proxy(&self, to: ManagedAddress) -> xexchange_pair_proxy::Proxy<Self::Api>;

    #[storage_mapper("wegld_token_id")]
    fn wegld_token_id(&self) -> SingleValueMapper<TokenIdentifier>;

    #[storage_mapper("xexchange_router_address")]
    fn xexchange_router_address(&self) -> SingleValueMapper<ManagedAddress>;

    #[storage_mapper("xexchange_simple_lock_address")]
    fn xexchange_simple_lock_address(&self) -> SingleValueMapper<ManagedAddress>;

    #[storage_mapper("wrap_contract_address")]
    fn wrap_contract_address(&self) -> SingleValueMapper<ManagedAddress>;
}
